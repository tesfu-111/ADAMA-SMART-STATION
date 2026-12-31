import hashlib
import hmac
import time
from dataclasses import dataclass
from datetime import datetime, timezone

from pymodbus.client import ModbusTcpClient

from .config import edge_settings


@dataclass
class SafetySnapshot:
    vehicle_loop_occupied: bool
    photocell_clear: bool
    emergency_stop_pressed: bool
    manual_release_engaged: bool
    barrier_state: str  # CLOSED | OPENING | OPEN | CLOSING | FAULT


class IsolatedBarrierController:
    """
    Interfaces ONLY with an opto-isolated dry-contact relay module wired to the
    barrier manufacturer's approved low-voltage OPEN trigger input.
    NEVER switches AC/DC barrier motor mains power directly.
    """

    def __init__(self) -> None:
        self._last_pulse_monotonic: float = 0.0
        self._executed_commands: set[str] = set()

    def read_safety_inputs(self) -> SafetySnapshot:
        client = ModbusTcpClient(edge_settings.relay_modbus_host, port=edge_settings.relay_modbus_port, timeout=1.5)
        if not client.connect():
            return SafetySnapshot(
                vehicle_loop_occupied=False,
                photocell_clear=False,
                emergency_stop_pressed=True,  # Fail-safe closed if safety PLC/relay unreachable
                manual_release_engaged=False,
                barrier_state="FAULT",
            )
        try:
            # Discrete inputs: 0=Loop, 1=Photocell(1=clear), 2=E-Stop(1=pressed), 3=ManualKey, 4=LimitOpen, 5=LimitClosed
            res = client.read_discrete_inputs(address=0, count=6)
            if res.isError():
                return SafetySnapshot(False, False, True, False, "FAULT")
            bits = list(res.bits[:6])
            loop_occ = bool(bits[0])
            photocell_ok = bool(bits[1])
            estop = bool(bits[2])
            manual_rel = bool(bits[3])
            limit_open = bool(bits[4])
            limit_closed = bool(bits[5])
            if estop:
                state = "FAULT"
            elif limit_open:
                state = "OPEN"
            elif limit_closed:
                state = "CLOSED"
            else:
                state = "OPENING"
            return SafetySnapshot(loop_occ, photocell_ok, estop, manual_rel, state)
        finally:
            client.close()

    def verify_command_hmac(self, cmd_code: str, command: str, event_id: str, provided_hmac: str) -> bool:
        canonical = f"{cmd_code}|{edge_settings.gate_device_code}|{command}|{event_id}".encode("utf-8")
        expected = hmac.new(edge_settings.barrier_command_hmac_secret.encode("utf-8"), canonical, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, provided_hmac or "")

    def trigger_open_pulse(self, command_code: str, event_id: str, expires_at_iso: str, command_hmac: str) -> tuple[bool, str]:
        if command_code in self._executed_commands:
            return False, "Duplicate barrier command blocked."

        if not self.verify_command_hmac(command_code, "OPEN_GATE", event_id, command_hmac):
            return False, "Invalid barrier command HMAC signature."

        expires_dt = datetime.fromisoformat(expires_at_iso.replace("Z", "+00:00"))
        if datetime.now(timezone.utc) >= expires_dt:
            return False, "Barrier command expired before relay pulse."

        elapsed = time.monotonic() - self._last_pulse_monotonic
        if self._last_pulse_monotonic > 0 and elapsed < edge_settings.command_cooldown_sec:
            return False, f"Cooldown active ({elapsed:.1f}s < {edge_settings.command_cooldown_sec}s)."

        safety = self.read_safety_inputs()
        if safety.emergency_stop_pressed:
            return False, "Safety interlock: Emergency Stop engaged."
        if safety.manual_release_engaged:
            return False, "Manual mechanical release engaged."
        if safety.barrier_state == "FAULT":
            return False, "Barrier safety controller reports FAULT."

        client = ModbusTcpClient(edge_settings.relay_modbus_host, port=edge_settings.relay_modbus_port, timeout=1.5)
        if not client.connect():
            return False, "Unable to reach isolated relay module."
        try:
            # Pulse dry-contact OPEN input for configured milliseconds (fail-safe spring return)
            client.write_coil(edge_settings.relay_open_coil, True)
            time.sleep(edge_settings.relay_pulse_ms / 1000.0)
            client.write_coil(edge_settings.relay_open_coil, False)
            self._last_pulse_monotonic = time.monotonic()
            self._executed_commands.add(command_code)
            return True, "OPEN_TRIGGERED"
        finally:
            client.close()
