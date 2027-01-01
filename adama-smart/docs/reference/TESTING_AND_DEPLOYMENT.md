# Adama Smart Station — Testing Procedures & Deployment Instructions

## 1. Bench & Field Testing Procedures

### A. Hardware & Safety Interlock Bench Test
1. Wire the opto-isolated relay module (`DO Coil 0`) to a multimeter / LED test indicator (disconnect barrier motor during bench validation).
2. Engage the **Emergency Stop** NC switch (`DI 2 = 1`) and send a valid Entry scan or Manual Override:
   - Verify backend & edge controller reject `OPEN_GATE` with `E_STOP_ACTIVE` and coil `0` never energizes.
3. Simulate a **stale command** (`expires_at` > 15s old) or tampered HMAC:
   - Verify `IsolatedBarrierController.trigger_open_pulse()` refuses actuation and logs `EXPIRED` / invalid signature.
4. Send two valid scans within `8 seconds`:
   - Verify duplicate barrier activation cooldown suppresses the second relay pulse.

### B. Atomic Database & Visit Invariant Tests
1. **Entry -> Duplicate Entry Test**: Scan a verified minibus QR at Entry Gate A (`INSIDE STATION`, `OPEN` visit created). Immediately scan the same QR at Entry Gate A again -> must return `409 Conflict` (`Duplicate entry blocked`) and `KEEP_CLOSED`.
2. **Concurrent Race Test**: Fire two simultaneous `POST /api/v1/gate/scans` requests with different `event_id`s for the same minibus at Entry -> PostgreSQL `SELECT ... FOR UPDATE` + `uq_vehicle_open_visit` partial unique index guarantees exactly one succeeds and one is rejected.
3. **Replay Attack Test**: Resend an identical `event_id` -> returns `idempotentReplay: true` and `barrierCommand: "KEEP_CLOSED"` without re-opening the barrier.
4. **Revocation Test**: Revoke & replace a vehicle QR card, then scan the old QR token -> returns `403` (`Rejected - Revoked QR`) and keeps the barrier closed.
5. **Offline Fail-Closed & Recovery Sync Test**: Disconnect WAN from the edge controller, scan a QR at the pedestal -> barrier stays **CLOSED** and event buffers into SQLite `offline_queue.db`. Restore WAN -> edge controller syncs chronologically via `/scans/sync` with `barrierCommand: "KEEP_CLOSED"`.

## 2. Production Deployment Instructions

### Step 1: Supabase PostgreSQL Migrations
```bash
psql "$DATABASE_URL" -f database/001_schema.sql
psql "$DATABASE_URL" -f database/002_rls_policies.sql
psql "$DATABASE_URL" -f database/003_automatic_gate_access_control.sql
```

### Step 2: Python FastAPI Backend
```bash
cd fastapi-backend
cp .env.example .env   # Populate DATABASE_URL, JWT_SECRET, BARRIER_COMMAND_HMAC_SECRET
docker build -t adama-gate-api .
docker run -d --name adama-gate-api -p 8000:8000 --env-file .env adama-gate-api
```
Terminate TLS 1.3 at Caddy / Nginx / Cloudflare Tunnel in front of port `8000`.

### Step 3: Next.js Admin Dashboard
```bash
cd nextjs-frontend
cp .env.example .env.local
npm install && npm run build && npm start
```

### Step 4: Industrial Edge Gate Controller (Entry & Exit Lanes)
```bash
sudo mkdir -p /opt/adama-gate-controller /var/lib/adama-gate
sudo cp -r edge-controller/* /opt/adama-gate-controller/
cd /opt/adama-gate-controller
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env   # Set GATE_DEVICE_CODE, GATE_DEVICE_API_KEY, BARRIER_COMMAND_HMAC_SECRET
sudo cp systemd/adama-gate-controller.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now adama-gate-controller
```
