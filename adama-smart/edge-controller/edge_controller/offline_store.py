import sqlite3
import threading
from datetime import datetime, timezone

from .config import edge_settings


class OfflineScanQueue:
    """
    Queues scan events during WAN outages for chronological sync upon recovery.
    SECURITY RULE: Never authorizes automatic gate opening from stale offline credentials.
    """

    def __init__(self, db_path: str = edge_settings.offline_db_path) -> None:
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS queued_scans (
              event_id TEXT PRIMARY KEY,
              qr_token TEXT NOT NULL,
              direction TEXT NOT NULL,
              captured_at TEXT NOT NULL,
              attempts INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        self._conn.commit()

    def enqueue(self, event_id: str, qr_token: str, direction: str) -> None:
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._lock:
            self._conn.execute(
                "INSERT OR IGNORE INTO queued_scans(event_id, qr_token, direction, captured_at) VALUES (?, ?, ?, ?)",
                (event_id, qr_token, direction, now_iso),
            )
            self._conn.commit()

    def pending(self, limit: int = 50) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT event_id, qr_token, direction, captured_at FROM queued_scans ORDER BY captured_at ASC LIMIT ?",
                (limit,),
            ).fetchall()
        return [
            {"event_id": r[0], "qr_token": r[1], "direction": r[2], "captured_at": r[3], "synced_offline": True}
            for r in rows
        ]

    def delete_batch(self, event_ids: list[str]) -> None:
        if not event_ids:
            return
        with self._lock:
            self._conn.executemany("DELETE FROM queued_scans WHERE event_id = ?", [(eid,) for eid in event_ids])
            self._conn.commit()

    def count(self) -> int:
        with self._lock:
            return int(self._conn.execute("SELECT COUNT(*) FROM queued_scans").fetchone()[0])
