import logging
import signal
import threading
import time
import uuid
from datetime import datetime, timezone

import httpx
import uvicorn
from fastapi import FastAPI

from .config import edge_settings
from .offline_store import OfflineScanQueue
from .relay_safety import IsolatedBarrierController
from .scanners import DualScannerManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("adama-edge-controller")

barrier = IsolatedBarrierController()
offline_queue = OfflineScanQueue()
local_app = FastAPI(title="Adama Edge Gate Controller Local API")


def _headers() -> dict[str, str]:
    return {
        "X-Scanner-Device-Id": edge_settings.gate_device_code,
        "X-Scanner-Api-Key": edge_settings.gate_device_api_key,
        "X-Request-Timestamp": datetime.now(timezone.utc).isoformat(),
    }


def handle_qr_scan(qr_token: str, source: str) -> None:
    event_id = str(uuid.uuid4())
    payload = {
        "event_id": event_id,
        "qr_token": qr_token,
        "direction": edge_settings.gate_direction,
        "captured_at": datetime.now(timezone.utc).isoformat(),
        "synced_offline": False,
    }
    try:
        with httpx.Client(timeout=4.0) as client:
            resp = client.post(f"{edge_settings.fastapi_base_url}/api/v1/gate/scans", json=payload, headers=_headers())
        if resp.status_code == 200:
            data = resp.json()
            if data.get("barrierCommand") == "OPEN_GATE":
                ok, detail = barrier.trigger_open_pulse(
                    data["barrierCommandCode"],
                    event_id,
                    data["expiresAt"],
                    data.get("commandHmac", ""),
                )
                ack_state = "EXECUTED" if ok else "FAULT"
                with httpx.Client(timeout=3.0) as client:
                    client.post(
                        f"{edge_settings.fastapi_base_url}/api/v1/barriers/commands/{data['barrierCommandCode']}/ack",
                        json={"execution_state": ack_state, "fault_code": None if ok else detail},
                        headers=_headers(),
                    )
            logger.info("Scan processed via %s event=%s decision=%s", source, event_id, data.get("decision"))
        else:
            logger.warning("Scan rejected by backend event=%s status=%s", event_id, resp.status_code)
    except httpx.HTTPError:
        # Fail-closed: DO NOT open barrier offline; queue scan for chronological reconciliation
        offline_queue.enqueue(event_id, qr_token, edge_settings.gate_direction)
        logger.error("Backend unreachable. Barrier kept CLOSED; scan event=%s buffered offline.", event_id)


def heartbeat_and_sync_loop(stop_event: threading.Event) -> None:
    while not stop_event.is_set():
        safety = barrier.read_safety_inputs()
        hb_payload = {
            "barrier_state": safety.barrier_state,
            "safety_sensors": {
                "vehicleLoopOccupied": safety.vehicle_loop_occupied,
                "photocellClear": safety.photocell_clear,
                "emergencyStopPressed": safety.emergency_stop_pressed,
                "manualReleaseEngaged": safety.manual_release_engaged,
            },
            "offline_queue_depth": offline_queue.count(),
        }
        try:
            with httpx.Client(timeout=4.0) as client:
                client.post(f"{edge_settings.fastapi_base_url}/api/v1/devices/heartbeat", json=hb_payload, headers=_headers())
                pending = offline_queue.pending(50)
                if pending:
                    sync_resp = client.post(
                        f"{edge_settings.fastapi_base_url}/api/v1/gate/scans/sync",
                        json={"scans": pending},
                        headers=_headers(),
                    )
                    if sync_resp.status_code == 200:
                        offline_queue.delete_batch([p["event_id"] for p in pending])
        except httpx.HTTPError:
            pass
        stop_event.wait(edge_settings.heartbeat_interval_sec)


@local_app.get("/local/status")
def local_status():
    safety = barrier.read_safety_inputs()
    return {
        "device_code": edge_settings.gate_device_code,
        "direction": edge_settings.gate_direction,
        "barrier_state": safety.barrier_state,
        "safety_sensors": safety.__dict__,
        "offline_queue_depth": offline_queue.count(),
    }


def main() -> None:
    stop_event = threading.Event()
    scanners = DualScannerManager(handle_qr_scan)
    scanners.start()
    threading.Thread(target=heartbeat_and_sync_loop, args=(stop_event,), daemon=True).start()

    def _shutdown(_sig, _frame):
        stop_event.set()
        scanners.stop()

    signal.signal(signal.SIGTERM, _shutdown)
    uvicorn.run(local_app, host="127.0.0.1", port=8085, log_level="warning")


if __name__ == "__main__":
    main()
