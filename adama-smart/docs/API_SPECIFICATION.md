# Adama Smart Station — API Specification

## Authentication
- **Hardware Gate Controllers**:
  - `X-Scanner-Device-Id`: `SCN-ENTRY-01`
  - `X-Scanner-Api-Key`: `<issued-device-secret>`
  - `X-Request-Timestamp`: ISO-8601 UTC timestamp (must be within `±120s` replay window)
- **Admin / Control Center Users**:
  - `Authorization: Bearer <JWT>` (`station_admin`, `super_admin`, `city_police`, `traffic_police`)

## Endpoints (FastAPI `/api/v1` & Express Live Runtime `/api`)

### 1. Process Gate Scan (Atomic Transaction)
- **POST** `/api/v1/gate/scans` (Live Express equivalent: `POST /api/gate/scans`)
- **Body**:
  ```json
  {
    "event_id": "550e8400-e29b-41d4-a716-446655440000",
    "qr_token": "VQR-...",
    "direction": "Entry",
    "captured_at": "2026-12-13T18:30:00Z",
    "synced_offline": false
  }
  ```
- **200/201 Authorized Response**:
  - Returns `decision: "AUTHORIZED"`, `vehicleStatus: "INSIDE STATION" | "EXITED"`, `visitCode`, `barrierCommand: "OPEN_GATE"`, `barrierCommandCode`, `expiresAt` (+15s TTL), and `commandHmac`.
- **403/409 Rejected Response**:
  - Unregistered, revoked QR, unverified vehicle/driver/company, route mismatch, duplicate Entry (`OPEN` visit exists), or invalid Exit (no `OPEN` visit) -> returns `barrierCommand: "KEEP_CLOSED"`.

### 2. Offline Scan Batch Synchronization
- **POST** `/api/v1/gate/scans/sync` (Live Express: `POST /api/gate/scans/sync`)
- Synchronizes buffered scans chronologically (`synced_offline: true`).
- **Security Guarantee**: Always returns `barrierCommand: "KEEP_CLOSED"` — never opens a barrier from stale offline credentials.

### 3. Edge Controller Heartbeat & Safety Telemetry
- **POST** `/api/v1/devices/heartbeat` (Live Express: `POST /api/gate/devices/heartbeat`)
- Reports `barrier_state` (`CLOSED | OPENING | OPEN | CLOSING | FAULT`), `safety_sensors` (`vehicleLoopOccupied`, `photocellClear`, `emergencyStopPressed`, `manualReleaseEngaged`), and optional `fault_message`.

### 4. Barrier Command Feedback & Manual Override
- **POST** `/api/v1/barriers/commands/{command_code}/ack` (Live Express: `POST /api/gate/commands/{id}/ack`)
- **POST** `/api/v1/barriers/{device_id}/manual-override` (Live Express: `POST /api/gate/barriers/{deviceId}/manual-override`) — Admin only, requires `reason >= 5 chars`, checks E-stop/Fault interlocks, logs immutable audit entry.
- **POST** `/api/v1/barriers/{device_id}/ack-fault` (Live Express: `POST /api/gate/barriers/{deviceId}/ack-fault`)
