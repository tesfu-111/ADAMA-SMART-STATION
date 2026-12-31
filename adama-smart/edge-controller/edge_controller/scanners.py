import hashlib
import socket
import threading
import time
from typing import Callable

import serial

from .config import edge_settings


class DualScannerManager:
    """
    Listens simultaneously to:
      1) Fixed Ethernet QR scanner over TCP socket
      2) Backup handheld USB scanner over virtual COM serial port
    Applies a 2-second SHA-256 debounce so identical reads are not spammed,
    without ever storing or logging raw QR secrets.
    """

    def __init__(self, on_qr_read: Callable[[str, str], None]) -> None:
        self._on_qr_read = on_qr_read
        self._stop = threading.Event()
        self._recent_hashes: dict[str, float] = {}
        self._lock = threading.Lock()

    def _emit(self, raw_payload: str, source: str) -> None:
        clean = raw_payload.strip()
        if not clean:
            return
        digest = hashlib.sha256(clean.encode("utf-8")).hexdigest()
        now = time.monotonic()
        with self._lock:
            last = self._recent_hashes.get(digest, 0.0)
            if now - last < 2.0:
                return
            self._recent_hashes[digest] = now
        self._on_qr_read(clean, source)

    def _ethernet_loop(self) -> None:
        while not self._stop.is_set():
            try:
                with socket.create_connection(
                    (edge_settings.ethernet_scanner_host, edge_settings.ethernet_scanner_port), timeout=5.0
                ) as sock:
                    sock.settimeout(1.0)
                    buf = ""
                    while not self._stop.is_set():
                        try:
                            chunk = sock.recv(1024).decode("utf-8", errors="ignore")
                            if not chunk:
                                break
                            buf += chunk
                            while "\n" in buf or "\r" in buf:
                                line, _, buf = buf.replace("\r", "\n").partition("\n")
                                self._emit(line, "Fixed Network")
                        except socket.timeout:
                            continue
            except OSError:
                time.sleep(3.0)

    def _usb_serial_loop(self) -> None:
        while not self._stop.is_set():
            try:
                with serial.Serial(edge_settings.usb_serial_port, edge_settings.usb_serial_baud, timeout=1.0) as ser:
                    while not self._stop.is_set():
                        line = ser.readline().decode("utf-8", errors="ignore")
                        if line:
                            self._emit(line, "Handheld USB")
            except Exception:
                time.sleep(5.0)

    def start(self) -> None:
        threading.Thread(target=self._ethernet_loop, daemon=True, name="eth-qr-scanner").start()
        threading.Thread(target=self._usb_serial_loop, daemon=True, name="usb-qr-scanner").start()

    def stop(self) -> None:
        self._stop.set()
