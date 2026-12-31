# Adama Smart Station Management & Passenger Information System
## Comprehensive 10-Page Technical Implementation Paper

**Document Classification:** System Architecture, Engineering Implementation & Deployment Specification  
**System Name:** Adama Smart Station (`Adama Smart Station Management & Passenger Information System`)  
**Primary Hub:** Adama, Oromia Region, Ethiopia (East Africa Time / `UTC+3`)  
**Version:** 2.0 (Production Architecture, Level 1–3 Minibus Tariff Engine & Industrial Edge Gate Control)

---

## Page 1: Executive Summary, Problem Domain & System Objectives

### 1.1 Executive Summary
The **Adama Smart Station Management & Passenger Information System** is a multi-tier, real-time transportation governance, automated gate access control, parcel logistics, and passenger information platform engineered for Adama's intercity bus and minibus terminal in Oromia, Ethiopia. Designed around the operational principle *"Your Station. Your Journey. Your Safety."*, the platform unifies physical gate hardware (fixed Ethernet QR scanners, handheld USB backup scanners, opto-isolated barrier relays, and loop/photocell safety sensors), atomic PostgreSQL transaction processing, multi-role web consoles, and a live public passenger availability feed.

Unlike conventional station software that relies on manual gate logs or static timetables, Adama Smart Station links physical vehicle movement directly to public passenger visibility. When a verified minibus (Level 1, Level 2, or Level 3) or coach bus scans its encrypted QR credential at the **Entry Gate**, the system atomically opens a station visit, validates route and verification eligibility, activates the barrier relay under hardware safety interlocks, and immediately publishes the vehicle to the public **Check From Home** and **Live Gate Board** displays. When the vehicle completes boarding and scans at the **Exit Gate**, the visit closes, dwell time is computed, and the vehicle is automatically removed from the active inside-station feed.

### 1.2 Operational Challenges Addressed
Regional intercity hubs such as Adama handle high-frequency minibus and coach departures across corridors including Addis Ababa (Finfinnee), Bishoftu, Modjo, Asella, Ziway/Batu, Shashemene, Hawassa, Jimma, Bale Robe, Nekemte, Ambo, and Metehara. Historical operational pain points included:
1. **Unverified Station Entries & Cloned Passes:** Paper permits and visual plate checks could not prevent revoked or expired vehicles from entering loading bays.
2. **Passenger Information Asymmetry:** Commuters traveled to the terminal without knowing whether Level 1–3 minibuses or buses to their destination were actually inside the station or already departed.
3. **Inconsistent Fare Enforcement:** Minibuses operate across tiered service classifications (**Level 1**, **Level 2**, and **Level 3**), requiring transparent, authority-approved official tariffs per route, vehicle type, and level.
4. **Gate Safety & Accountability:** Automated barriers require strict electrical isolation, fail-closed offline behavior, duplicate-activation cooldowns, and immutable audit trails for traffic and municipal authorities.
5. **Fragmented Parcel & News Workflows:** Station notices, fare updates, and intercity parcel shipments lacked digital chain-of-custody tracking and multilingual public access.

### 1.3 Core Engineering Objectives
| Objective | Implementation Mechanism | Verification Guarantee |
| :--- | :--- | :--- |
| **Zero-Trust Gate Authorization** | SHA-256 hashed QR credentials (`VQR-...`), scrypt-hashed scanner API keys, `±120s` replay window | Raw QR secrets are never stored in DB or logs (`token_hash` only) |
| **Atomic Visit Consistency** | PostgreSQL `process_gate_scan()` with `SELECT ... FOR UPDATE` & partial unique indexes | Prevents double-entry, exit-without-entry, and duplicate active visits |
| **Live Passenger Transparency** | SSE (`/api/public/stream`) & Supabase Realtime backed strictly by `OPEN` visits | Public feed reflects real vehicles physically inside the station |
| **Level-Aware Tariff Clarity** | `vehicle_level` (`1`, `2`, `3`) on both `vehicles` and `tariffs` tables | Passengers filter availability and fares by exact Minibus Level |
| **Industrial Barrier Safety** | Opto-isolated Modbus TCP dry-contact relay, `15s` HMAC command TTL, `8s` cooldown, DI safety interlocks | Emergency stop, photocell obstruction, or WAN outage forces `KEEP_CLOSED` |
| **Multilingual Accessibility** | Full UI and news translation bundles in English (`en`), Afaan Oromo (`om`), and Amharic (`am`) | Language switcher persists preferences across sessions |

---

<div style="page-break-after: always;"></div>

## Page 2: System Architecture & Technology Stack

### 2.1 Dual-Runtime Architecture Overview
The repository implements a **unified full-stack runtime** (Vite + React + TypeScript frontend and Express + TypeScript backend backed by PostgreSQL) alongside an **industrial edge gate controller** (`edge-controller/` for Raspberry Pi/Linux IPC gate deployments).

```
+-----------------------------------------------------------------------------------+
|                        PUBLIC & MULTI-ROLE WEB PORTALS                            |
|  Passenger Portal | Check From Home | News | Parcels | Driver | Control | Police  |
|  React 19 + Vite + Tailwind CSS v4 (src/)   |   Next.js Console (nextjs-frontend) |
+---------------------------------------+-------------------------------------------+
                                        | HTTPS / JWT / SSE (/api/public/stream)
                                        v
+-----------------------------------------------------------------------------------+
|                         APPLICATION & API BACKEND LAYER                           |
|   Express + TypeScript Runtime (server.ts)   |   FastAPI Async Backend (/api/v1)  |
|   JSON Store (server/db.ts -> data/)         |   PostgreSQL / Supabase (asyncpg)  |
+-------------------+-------------------------------------------+-------------------+
                    | HMAC-SHA256 Commands + Scan Events        | Realtime Publication
                    v                                           v
+---------------------------------------+     +-------------------------------------+
|     INDUSTRIAL EDGE GATE CONTROLLER   |     |   SUPABASE POSTGRESQL DATABASE      |
|   edge-controller/ (Python + systemd) |     |   001_schema, 002_rls, 003_gate_ac  |
|  - DualScannerManager (Eth + USB CDC) |     |   process_gate_scan() PL/pgSQL      |
|  - IsolatedBarrierController (Modbus) |     +-------------------------------------+
|  - OfflineScanQueue (SQLite fail-safe)|
+-------------------+-------------------+
                    | Opto-Isolated Dry Contact (COM/NO) + 6 Discrete Safety Inputs
                    v
+---------------------------------------+
|   PHYSICAL GATE HARDWARE              |
|   Fixed QR Scanner (TCP :9001)        |
|   Handheld USB Scanner (/dev/ttyACM0) |
|   Barrier Motor PLC + Loop/Photocell  |
+---------------------------------------+
```

### 2.2 Component Inventory & Technology Stack
| Layer | Primary Technologies | Key Source Paths | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend SPA** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, Recharts, `qrcode`, Lucide Icons | `src/App.tsx`, `src/components/*`, `src/i18n/translations.ts`, `src/lib/api.ts` | Passenger discovery, Check From Home, tariffs, news, parcels, driver, company, admin, control center & police consoles |
| **Live Express Runtime** | Node.js, Express 4, TypeScript (`tsx`), `crypto`, Server-Sent Events | `server.ts`, `server/db.ts`, `data/` | Complete API parity, auth/RBAC, atomic gate visit emulation, barrier commands, tariffs, parcels, news media, and SSE push |
| **Production API** | Python 3.11+, FastAPI, `asyncpg`, Pydantic v2, PyJWT (`HS256`) | `fastapi-backend/app/*` | High-concurrency async gate scan processing, device management, barrier HMAC issuance, public availability, operational reports |
| **Database & Rules** | PostgreSQL 15+ / Supabase, PL/pgSQL, Row Level Security (RLS), Realtime | `database/001_schema.sql`, `002_rls_policies.sql`, `003_automatic_gate_access_control.sql` | Relational integrity, single-open-visit partial unique constraints, atomic scan RPC, strict role-based data isolation |
| **Edge Gate Daemon** | Python 3, `pymodbus`, `pyserial`, `httpx`, `sqlite3`, `systemd` | `edge-controller/edge_controller/*`, `edge-controller/systemd/` | Dual-scanner ingestion, SHA-256 debounce, Modbus TCP relay pulsing, DI safety interlock polling, offline SQLite scan queue |
| **Next.js Admin Shell** | Next.js (App Router), React, Supabase Realtime client hook | `nextjs-frontend/app/page.tsx`, `nextjs-frontend/hooks/useRealtimeGate.ts` | Dedicated 12-view gate & fleet monitoring console subscribing to `vehicle_visits`, `scan_events`, `gate_devices`, and `barrier_commands` |

### 2.3 Real-Time State Propagation Model
1. **Browser-to-Server Live Sync (`server.ts`):** Clients connect to `GET /api/public/stream` using `EventSource`. Whenever a vehicle enters or exits a gate, a tariff changes, a schedule updates, or news is published, `server.ts` broadcasts a typed SSE event so all connected `CheckFromHomeDashboard`, `GateDisplayBoard`, `VehicleOccupancyBoard`, and `ControlCenterDashboard` views refresh within milliseconds without polling storms.
2. **Production Supabase Realtime (`003_automatic_gate_access_control.sql`):** PostgreSQL adds `vehicle_visits`, `scan_events`, `gate_devices`, and `barrier_commands` to `supabase_realtime`, allowing the Next.js console to receive row-level `INSERT`/`UPDATE` events directly from database commits.

---

<div style="page-break-after: always;"></div>

## Page 3: Database Design & Supabase PostgreSQL Schema

### 3.1 Core Relational Domain (`database/001_schema.sql`)
The production database schema uses UUID primary keys (`pgcrypto`) and strict `CHECK` constraints across 24 core tables and 10 gate access control tables:

| Domain | Tables | Key Constraints & Relationships |
| :--- | :--- | :--- |
| **Identity & RBAC** | `profiles`, `user_roles` | `preferred_language IN ('en', 'om', 'am')`; 7+ roles (`super_admin`, `station_admin`, `company_admin`, `driver`, `passenger`, `traffic_police`, `city_police`); `UNIQUE (user_id, role)` |
| **Station Infrastructure** | `stations`, `station_facilities`, `gates` | Coordinates (`map_x`, `map_y`), gate statuses (`Available`, `Assigned`, `Boarding`, `Boarding Closed`, `Maintenance`) |
| **Fleet & Personnel** | `transport_companies`, `company_documents`, `vehicles`, `vehicle_documents`, `drivers`, `driver_documents` | `vehicles.vehicle_level SMALLINT CHECK (vehicle_level IN (1, 2, 3))`; `capacity > 0 AND capacity <= 80`; `verification_status IN ('Pending', 'Verified', 'Rejected', 'Suspended')` |
| **Routes & Fares** | `routes`, `route_stops`, `tariffs` | `distance_km NUMERIC(7,2)`, `estimated_duration_min`; `tariffs.vehicle_level SMALLINT CHECK (vehicle_level IN (1, 2, 3))`; `official_fare_etb NUMERIC(10,2)` |
| **Scheduling & Ticketing** | `schedules`, `trips`, `gate_assignments`, `tickets`, `seat_reservations`, `gps_locations` | `UNIQUE (schedule_id, seat_number)` prevents double seat booking; `gps_locations` indexed by `(trip_id, recorded_at DESC)` |
| **Governance & Logs** | `passenger_reports`, `police_cases`, `announcements`, `notifications`, `audit_logs` | Immutable `audit_logs` indexed by `created_at DESC`; police case tracking linked 1:1 to `passenger_reports` |

### 3.2 Automatic Gate Access Control Schema (`database/003_automatic_gate_access_control.sql`)
To enforce hardware-grade consistency at physical Entry and Exit barriers, migration `003` introduces specialized tables and structural invariants:

1. **`qr_credentials`**: Stores `token_hash TEXT NOT NULL UNIQUE` (SHA-256 hex digest), `token_prefix` (e.g., `VQR-••••8a2f`), monotonic `version`, `status` (`ACTIVE`, `REVOKED`, `EXPIRED`), `issued_at`, `revoked_at`, and `revoked_reason`.
2. **`route_assignments`**: Maps a vehicle to an authorized `route_id` and `driver_id` with `is_active BOOLEAN`.
3. **`gate_devices`**: Registers fixed Ethernet or handheld USB gate controllers (`device_code`, `scanner_type`, `connection_interface`, `gate_direction IN ('Entry', 'Exit')`, `gate_checkpoint`, `device_secret_hash`, `barrier_enabled`, `barrier_state`, and JSONB `safety_sensors`).
4. **`scan_events`**: Immutable ledger of every scan (`event_id` idempotency key, `gate_device_id`, `credential_id`, `vehicle_id`, `direction`, `decision IN ('AUTHORIZED', 'REJECTED', 'DUPLICATE')`, `rejection_reason`, `masked_credential_ref`, `synced_offline`, `captured_at`, `processed_at`).
5. **`vehicle_visits`**: Tracks complete terminal visits (`visit_code`, `vehicle_id`, `status IN ('OPEN', 'CLOSED')`, `entry_event_id`, `entered_at`, `exit_event_id`, `exited_at`, and generated `dwell_minutes`).
6. **`barrier_commands` & `manual_barrier_overrides`**: Records HMAC-signed `OPEN_GATE` / `KEEP_CLOSED` directives with `expires_at`, `execution_state`, `idempotency_key`, and operator justification.
7. **`device_heartbeats` & `device_error_logs`**: Captures telemetry (`cpu_temp_c`, `offline_queue_depth`, `safety_sensors`) and hardware faults requiring admin acknowledgment.

### 3.3 Critical Database Invariants (Partial Unique Indexes)
Three partial unique indexes guarantee impossible invalid states even under concurrent gate scans:
```sql
CREATE UNIQUE INDEX uq_active_qr_per_vehicle
  ON qr_credentials(vehicle_id) WHERE status = 'ACTIVE';

CREATE UNIQUE INDEX uq_active_route_assignment_per_vehicle
  ON route_assignments(vehicle_id) WHERE is_active = true;

CREATE UNIQUE INDEX uq_vehicle_open_visit
  ON vehicle_visits(vehicle_id) WHERE status = 'OPEN';
```
Additionally, `vehicles` enforces `station_presence_status IN ('Outside Station', 'Waiting to Enter', 'Inside Station', 'Departed', 'Exited', 'In Service')`.

### 3.4 Row Level Security (`database/002_rls_policies.sql`)
RLS policies protect sensitive entities via `current_has_role(target_role)`:
- **`profiles`**: Self-read or `station_admin`/`super_admin`.
- **`driver_documents`**: Restricted to the owning driver, `station_admin`, `super_admin`, `traffic_police`, and `city_police`.
- **`tickets`**: Visible to owning passenger, `driver` (for boarding verification), `station_admin`, and `super_admin`.
- **`police_cases` & `audit_logs`**: Strictly isolated to authorized police and admin roles (`city_police`, `traffic_police`, `station_admin`, `super_admin`).

---

<div style="page-break-after: always;"></div>

## Page 4: Vehicle Registration, Minibus Levels (1–3) & Cryptographic QR Credentials

### 4.1 Vehicle Onboarding & Verification Workflow
Transport companies (`company_admin`) or station administrators (`station_admin`, `super_admin`) register vehicles through `/api/admin/vehicles` (Express) or `POST /api/v1/vehicles/` (FastAPI). Registration captures:
- **Plate & Classification:** `registrationNumber` (normalized uppercase), `vehicleType` (`Minibus`, `Mid-Bus`, `Coach Bus`, `Express Coach`), `capacity` (4–80 seats), `model`, and `year`.
- **Minibus Service Level (`vehicleLevel`):** For minibuses, vehicles are explicitly classified as **Level 1**, **Level 2**, or **Level 3** (`vehicleLevel?: 1 | 2 | 3`). Non-minibus vehicles omit or ignore level assignment, while all minibus records persist `vehicleLevel` across database storage, gate logs, and public availability feeds.
- **Compliance & Route Binding:** Insurance policy number, expiry date, document reference, and an active `assignedRouteId` linking the vehicle to an Adama origin route (e.g., Adama → Addis Ababa, Adama → Bishoftu, Adama → Hawassa).
- **Verification Gate:** Vehicles must hold `verificationStatus = 'Verified'` (along with their parent `transport_companies.verification_status = 'Verified'`) before automated Entry Gate authorization succeeds.

### 4.2 Minibus Level 1–3 Tariff Engine
Ethiopia's regional transport tariff structure differentiates minibuses by service/comfort level (**Level 1**, **Level 2**, **Level 3**). Adama Smart Station models this directly in `Tariff` (`src/types.ts`, `database/001_schema.sql`, `server.ts`):
- **Schema Binding:** `tariffs` stores `(route_id, vehicle_type, vehicle_level, service_type, official_fare_etb, effective_date, authority_ref, previous_fare_etb, previous_tariff_records)`.
- **Level-Aware Fare Resolution:** When computing `officialFareEtb` for a vehicle inside the station or a scheduled departure, the fare resolver first matches exact `(routeId, vehicleType, vehicleLevel)` before falling back to route/vehicle-type defaults.
- **Tariff Governance & Audit:** Updating a tariff via `POST /api/admin/tariffs` preserves `previousTariffRecords` and optionally publishes a localized **Transport Fare Update** notice (`NewsFareDetails` including `vehicleLevel`) with push/in-app notifications so passengers can verify official ETB fares before boarding.
- **Passenger Filtering:** Both **Check From Home** (`CheckFromHomeDashboard.tsx`) and **Official Tariffs** (`PassengerPortal.tsx` Station tab & `DestinationTariffManager.tsx`) expose dedicated **Level 1 / Level 2 / Level 3** selectors whenever Minibus is selected or viewed.

### 4.3 Cryptographic QR Credential Lifecycle
1. **Issuance (`VQR-...`):** Upon registration, the backend generates `24` bytes of CSPRNG entropy (`secrets.token_urlsafe(18)` in FastAPI; `crypto.randomBytes(18).toString('base64url')` in Express) prefixed with `VQR-`.
2. **One-Time Plaintext Exposure:** The raw QR secret (`printable_qr_secret` / `qrPayload`) is returned **only** at issuance or replacement time so an authorized admin can print or export the vehicle's laminated windshield/dashboard QR card (`QrTicketCard.tsx`).
3. **Hash-Only Storage:** Immediately before storage, the backend computes `SHA-256(raw_token)` and discards the plaintext from persistent database rows, storing only `token_hash` and `token_prefix` (`VQR-••••XXXX`).
4. **Revocation & Rotation (`POST /api/v1/vehicles/{vehicle_id}/qr/revoke-and-replace` or `/api/admin/vehicles/:id/revoke-qr`):**
   - Acquires a `FOR UPDATE` row lock on the vehicle.
   - Marks the prior `ACTIVE` credential as `REVOKED` with timestamp, operator ID, and mandatory `reason`, appending a `RevokedQrTokenRecord` to the audit trail.
   - Increments `version` (`v1 -> v2 -> ...`) and issues a fresh `ACTIVE` hash.
   - Any subsequent physical scan of the old sticker/card at any gate is immediately blocked as `Rejected - Revoked QR` and logged as a `GateSecurityAttempt`.

---

<div style="page-break-after: always;"></div>

## Page 5: Physical Scanner Integration & Industrial Edge Controller

### 5.1 Gate Hardware Topology
Adama Smart Station separates Entry and Exit checkpoints physically and logically (`docs/SCANNER_CONFIGURATION.md`):
- **Primary Scanner (Fixed Network):** Industrial 2D CMOS QR imager mounted on a weatherproof pedestal (`IP65`) facing the driver-side windshield at `1.2m` height, communicating over wired Gigabit Ethernet TCP (`port 9001`, newline-terminated frames).
- **Backup Scanner (Handheld USB):** Ruggedized 2D barcode scanner tethered inside the gate attendant booth, configured in **USB CDC Virtual COM** mode (`/dev/ttyACM0`, `115200 8N1`, suffix `\r\n`) or **USB HID** keyboard emulation for direct browser-based fallback via `StationGateScanner.tsx`.

### 5.2 `DualScannerManager` (`edge-controller/edge_controller/scanners.py`)
The Python edge service runs two concurrent daemon threads (`eth-qr-scanner` and `usb-qr-scanner`) feeding a unified thread-safe callback:
```
[Fixed TCP :9001] ----\
                       +--> _emit(raw_payload, source)
[USB CDC /dev/ttyACM0]/        |
                               v
                  SHA-256(clean_payload) + 2.0s Lock Window
                               |
            +------------------+------------------+
            | (< 2.0s duplicate)                  | (New read >= 2.0s)
            v                                     v
      Drop silently                     Dispatch HTTPS POST /api/v1/gate/scans
     (No spam / No log)                 with X-Scanner-Device-Id + X-Scanner-Api-Key
```
- **Zero-Secret Debounce:** Duplicate Suppression uses an in-memory map of `SHA-256(payload) -> monotonic_timestamp` (`2.0` seconds), ensuring continuous camera reads of a stationary windshield QR code do not flood the backend while never logging or caching the raw QR secret.
- **Auto-Reconnect Resilience:** Socket disconnects on the Ethernet scanner wait `3.0s` before reconnecting; USB serial disconnects wait `5.0s`, allowing hot-swapping without restarting the `systemd` daemon.

### 5.3 Device Registration, Heartbeats & Telemetry (`devices.py`, `main.py`)
1. **Provisioning:** Admins register each scanner (`ENT-GATE-01`, `EXT-GATE-01`, etc.) specifying `scanner_type`, `connection_interface`, `gate_direction` (`Entry` or `Exit`), `gate_checkpoint`, optional `assigned_route_id`, and `controller_host`. The server generates `adm_scn_...`, stores only its **scrypt hash** (`N=16384, r=8, p=1`), and shows the raw key once.
2. **Periodic Heartbeat (`heartbeat_interval_sec`, default `15s`):** The edge controller reads all 6 Modbus discrete inputs, computes `barrier_state` (`CLOSED`, `OPENING`, `OPEN`, `CLOSING`, `FAULT`), checks `OfflineScanQueue.count()`, and posts to `/api/v1/devices/heartbeat` (or `/api/gate/devices/heartbeat`).
3. **Fault Escalation:** If `emergency_stop_pressed` is true, the Modbus PLC is unreachable, or a coil failure occurs, the device reports `fault_code` and `fault_message`, flipping `gate_devices.barrier_state` to `FAULT` and inserting a `CRITICAL` entry into `device_error_logs` visible in the Control Center.

### 5.4 Browser Fallback Scanner (`StationGateScanner.tsx`)
When a physical lane runs a kiosk browser with a USB HID handheld scanner, `StationGateScanner.tsx` auto-focuses an input buffer with `120ms` burst capture, supports manual camera QR scanning (`QrScannerModal.tsx`), manages local browser offline queueing (`OfflineGateScanItem[]`), and enforces the same direction/device credentials.

---

<div style="page-break-after: always;"></div>

## Page 6: Automatic Entry, Exit & Atomic Visit Lifecycle

### 6.1 Atomic Stored Procedure (`process_gate_scan` in `003_automatic_gate_access_control.sql`)
All online and synced offline gate scans funnel through the PostgreSQL stored procedure `process_gate_scan(...)` inside an ACID transaction. The execution sequence is strictly ordered:

1. **Idempotency Check:** Query `scan_events` by `event_id`. If already processed, immediately return `{ "idempotentReplay": true, ... }` with `decision = 'DUPLICATE'` and `barrierCommand = 'KEEP_CLOSED'`, preventing double barrier openings on network retries.
2. **Device Authentication & Direction Validation:** Lock `gate_devices` (`FOR UPDATE`). Confirm device `status = 'Active'` and `gate_direction == p_direction`. A scanner registered for `Entry` cannot authorize `Exit` scans (`Scanner direction mismatch`).
3. **Credential Resolution:** Look up `qr_credentials` by `token_hash`.
   - Missing hash → Insert `REJECTED` event (`QR credential not registered`).
   - `status != 'ACTIVE'` → Insert `REJECTED` event (`QR credential is REVOKED/EXPIRED`).
4. **Vehicle & Company Verification:** Join `vehicles`, `transport_companies`, and active `route_assignments`.
   - Require `v.verification_status = 'Verified'` and `c.verification_status = 'Verified'`.
   - Require active `route_assignment` and `r.status = 'Active'`.
   - If the gate device is pinned to a specific `assigned_route_id`, enforce route match (`Route mismatch for gate checkpoint`).
5. **Visit State Machine (`SELECT ... FOR UPDATE` on `vehicle_visits`):**
   - **Entry Gate (`p_direction = 'Entry'`):**
     - If an `OPEN` visit already exists for `vehicle_id`: **REJECT** (`Vehicle already has an OPEN station visit`).
     - Otherwise, insert a new `vehicle_visits` row (`status = 'OPEN'`, `visit_code = 'VST-...'`), update `vehicles.station_presence_status = 'Inside Station'` and `last_entry_at`.
   - **Exit Gate (`p_direction = 'Exit'`):**
     - Require an existing `OPEN` visit (`FOR UPDATE`). If none exists: **REJECT** (`Exit denied: vehicle has no OPEN Entry visit`).
     - Otherwise, update `vehicle_visits` to `status = 'CLOSED'`, set `exited_at`, compute `dwell_minutes`, update `vehicles.station_presence_status = 'Exited'` and `last_exit_at`, and auto-transition active `Boarding`/`Scheduled` trips for that vehicle to `Departed`.

### 6.2 Live Public Passenger Availability Auto-Publishing
Public endpoints (`GET /api/v1/public/availability` in FastAPI and `GET /api/public/station` in Express) derive `availableVehicles` directly from **open visits** (`vehicle_visits.status = 'OPEN'`) joined with verified vehicles, companies, active routes, and level-aware tariffs:
- **Entry Scan → Instant Visibility:** Within one database commit and SSE broadcast, passengers viewing **Check From Home** see the newly arrived minibus (including its **Level 1 / 2 / 3** badge, plate/privacy ID, company, route distance, official ETB tariff, and entry timestamp).
- **Exit Scan → Instant Removal:** Once the Exit Gate closes the visit, the vehicle disappears from `availableVehicles` and updates `trafficSummary` (`confirmedInsideCount`, `confirmedEnteredLastHour`, `confirmedExitedLastHour`), eliminating ghost listings of departed buses.

### 6.3 Barrier Command Issuance
When `decision = 'AUTHORIZED'`, `barrier_enabled = true`, `synced_offline = false`, `emergencyStopPressed = false`, and `barrier_state != 'FAULT'`, `process_gate_scan` inserts a `PENDING` `barrier_commands` row (`OPEN_GATE`, `expires_at = now() + 15s`) and increments `gate_devices.last_scan_count`. The API layer attaches the `commandHmac` before returning HTTP `200` to the edge controller.

---

<div style="page-break-after: always;"></div>

## Page 7: Barrier Control, Opto-Isolated Wiring & Hardware Safety Interlocks

### 7.1 Electrical Isolation Principle (`docs/HARDWARE_WIRING.md`)
The edge controller **never** switches AC mains (`220V`) or DC barrier motor power directly. Instead, it drives an industrial **opto-isolated dry-contact relay module** over isolated LAN Modbus TCP (`port 502`), wired strictly to the barrier manufacturer's low-voltage (`12V`/`24V DC`) `OPEN` trigger terminal:

```
[Raspberry Pi / Linux IPC] --(Modbus TCP :502)--> [Opto-Isolated Relay PLC]
                                                      |
        +---------------------------------------------+--------------------------------+
        | Dry-Contact Coil 0 (COM/NO)                 | 6 Optical Discrete Inputs (DI) |
        v                                             v                                |
[Barrier Control Board]                       DI 0: Inductive Vehicle Loop (Occupied)  |
  - Low-voltage OPEN pulse (600 ms)           DI 1: IR Safety Photocell (1 = Clear)    |
  - Internal spring-return / auto-close       DI 2: Mushroom Emergency Stop (1 = Trip) |
  - Local loop/photocell anti-crush           DI 3: Manual Mechanical Key Release      |
                                              DI 4: Boom Limit Switch OPEN             |
                                              DI 5: Boom Limit Switch CLOSED           |
```

### 7.2 `IsolatedBarrierController` Safety Pipeline (`relay_safety.py`)
Before pulsing `relay_open_coil` (`600 ms`), `trigger_open_pulse(...)` enforces **seven sequential safety checks**:
1. **Idempotency Guard:** Blocks any `command_code` present in `_executed_commands`.
2. **HMAC-SHA256 Verification:** Recomputes `HMAC(secret, "{cmd_code}|{device_code}|{command}|{event_id}")` and compares using constant-time `hmac.compare_digest`.
3. **Command TTL Expiration:** Rejects commands where `now(UTC) >= expires_at` (`15` seconds default TTL), preventing delayed network packets from opening the gate minutes later.
4. **Activation Cooldown:** Enforces `command_cooldown_sec = 8.0s` between consecutive pulses to stop rapid double-triggers or tailgating triggers.
5. **Fail-Safe PLC Poll (`read_safety_inputs`):** Connects to the Modbus TCP module (`1.5s` timeout). If unreachable or erroring, defaults to `emergency_stop_pressed=True, barrier_state='FAULT'`.
6. **Hardware Interlock Inspection:** Blocks activation if `emergency_stop_pressed` (`DI 2`), `manual_release_engaged` (`DI 3`), or `barrier_state == 'FAULT'`.
7. **Momentary Dry-Contact Pulse & Acknowledgment:** Writes `Coil 0 = True`, sleeps `0.6s`, writes `Coil 0 = False`, records monotonic timestamp, and sends `POST /api/v1/barriers/commands/{command_code}/ack` (`EXECUTED` or `BLOCKED`/`EXPIRED`/`FAULT`).

### 7.3 Manual Override & Fault Recovery (`barriers.py`)
Authorized station admins (`station_admin`, `super_admin`) can issue `POST /api/v1/barriers/{device_id}/manual-override` (`OPEN_GATE` or `KEEP_CLOSED`) with a mandatory `reason` (5–300 chars). The backend still enforces `emergencyStopPressed == false`, `barrier_state != 'FAULT'`, and the 8-second cooldown before recording rows in `barrier_commands`, `manual_barrier_overrides`, and `audit_logs`. Faults can only be cleared explicitly via `POST /api/v1/barriers/{device_id}/ack-fault` after physical inspection.

### 7.4 Offline Fail-Closed Behavior (`OfflineScanQueue`)
During WAN/internet outages, the edge daemon saves scan payloads in SQLite (`/var/lib/adama-edge/offline_scans.db`) with `event_id`, `qr_token`, `direction`, and `captured_at`.
- **SECURITY RULE:** The barrier **stays `CLOSED` (`KEEP_CLOSED`)** when offline. Stale cached credentials never auto-open physical barriers; attendants inspect vehicles visually and use the physical key switch if emergency passage is required.
- Upon connectivity recovery, `sync_offline_queue()` uploads batches of up to 50 chronological events to `POST /api/v1/gate/scans/sync` (`synced_offline=True`), reconciling `vehicle_visits` and `audit_logs` while still forcing `barrierCommand = 'KEEP_CLOSED'`.

---

<div style="page-break-after: always;"></div>

## Page 8: Backend API Specification & Security Architecture

### 8.1 Endpoint Surface Summary
Both the Express runtime (`/api/*`) and FastAPI production service (`/api/v1/*`) expose clean, strongly validated REST interfaces:

| Domain | Key Endpoints | Auth / Role | Core Function |
| :--- | :--- | :--- | :--- |
| **Auth & Prefs** | `POST /api/auth/login`, `/register`, `/reset-password`, `GET /api/auth/me`, `PATCH /api/auth/preferences` | Public / JWT Bearer | Scrypt password auth, role claims, language (`en`/`om`/`am`) & notification prefs |
| **Public Feeds** | `GET /api/public/station`, `GET /api/public/stream` (SSE), `GET /api/v1/public/availability` | Public (Rate-limited) | Live inside-station vehicles (with `vehicleLevel`), destination summaries, tariffs, announcements, gate activity |
| **Gate Scans** | `POST /api/v1/gate/scans` (`/api/gate/scans`), `POST /api/v1/gate/scans/sync` | Gate Device Headers | Atomic QR validation, visit open/close, HMAC barrier command issuance, offline batch reconciliation |
| **Devices & Barriers** | `GET/POST /api/v1/devices/`, `POST /api/v1/devices/heartbeat`, `POST /api/v1/barriers/{id}/manual-override`, `POST /api/v1/barriers/commands/{code}/ack`, `POST /api/v1/barriers/{id}/ack-fault` | Device Headers / Admin JWT | Scanner registration, key rotation, sensor heartbeats, fault logging, signed manual overrides & command acks |
| **Fleet, Tariffs & Routes** | `POST/PATCH /api/admin/vehicles`, `POST /api/admin/vehicles/:id/revoke-qr`, `POST/PATCH /api/admin/routes`, `POST /api/admin/tariffs`, `POST /api/admin/schedules` | `station_admin`, `super_admin`, `company_admin` | Fleet onboarding (`vehicleLevel` 1–3), QR rotation, OSRM/verified corridor distance calculation, level-based tariff updates |
| **Ticketing & Driver** | `POST /api/tickets`, `POST /api/tickets/:id/cancel`, `POST /api/tickets/verify`, `POST /api/queues/join`, `POST /api/driver/trips/:id/status`, `/gps`, `POST /api/trips/:id/occupancy` | `passenger`, `driver`, Admin | Seat reservation, boarding QR verification, digital gate queues, trip lifecycle & occupancy reporting |
| **News & Parcels** | `GET/POST/PATCH/DELETE /api/news`, `/api/admin/news`, `POST /api/parcels`, `GET /api/parcels/track/:code`, `POST /api/parcels/:id/pay`, OTP & delivery endpoints | Public / Auth / Staff | Multilingual station news + media upload, parcel intake, dynamic pricing, payment & OTP-verified delivery |
| **Operations & Police** | `GET /api/v1/reports/inside-station`, `/rejected-scans`, `/summary/{period}`, `GET /api/control-center/summary`, `GET /api/police/lookup`, `/fleet-monitor` | Police & Admin Roles | Live inside-station telemetry, rejected QR audit, daily/weekly/monthly dwell analytics, plate/driver verification |

### 8.2 Cryptographic & Network Security Controls
1. **Scanner Authentication (`authenticate_gate_device`):**
   - Requires `X-Scanner-Device-Id`, `X-Scanner-Api-Key`, and optional `X-Request-Timestamp` (ISO-8601 UTC).
   - Rejects requests outside `replay_window_seconds = 120s` to neutralize captured traffic replay.
   - Verifies `X-Scanner-Api-Key` against `device_secret_hash` using `scrypt` (`n=16384, r=8, p=1`) and `hmac.compare_digest`.
2. **JWT & RBAC Enforcement:**
   - Express signs tokens with HMAC-SHA256 using ephemeral or `AUTH_SECRET` environment configuration; FastAPI decodes `HS256` JWTs via `require_admin_roles(...)`.
   - Rate-limiting middleware in `server.ts` throttles sensitive routes (`login`: 25/min, `register`: 15/min, `gate/scans`: 120/min, `heartbeat`: 180/min, `parcels`: 20/min).
3. **Secret Hygiene (`mask_qr_secret` & `hash_qr_secret`):**
   - Raw `VQR-...` tokens are hashed immediately with `SHA-256`; logs and database columns (`scan_events.masked_credential_ref`) only ever store masked previews such as `VQR-••••9x2a (sha256:4f8c19ab)`.
4. **Immutable Audit Trail:** Every administrative mutation (vehicle verification, QR revocation, manual barrier override, tariff change, user suspension) and every gate scan decision writes a structured record to `audit_logs` with actor identity, role, target, and timestamp.

---

<div style="page-break-after: always;"></div>

## Page 9: Frontend Portals, Real-Time Passenger Experience & Multilingual Support

### 9.1 Role-Based Workspace Architecture (`src/App.tsx`)
The React 19 SPA routes users seamlessly across public and authenticated workspaces based on role and navigation context:
- **Public & Passenger Navigation:** `Home`, `Check From Home`, `News & Notices`, `Parcels`, `Search`, `Station (Official Tariffs)`, and `Profile` (with global Search trigger and `EN / OM / AM` language selector integrated directly in the header navbar).
- **Authenticated Operational Consoles:**
  - **Driver Portal (`DriverPortal.tsx`):** Displays assigned schedule, trip state transitions (`Scheduled -> Boarding -> Departed -> In Transit -> Arrived`), live GPS sharing, ticket QR verification (`QrScannerModal.tsx`), queue caller, and verified occupancy reporting.
  - **Admin & Company Portal (`AdminDashboard.tsx`, `DestinationTariffManager.tsx`, `AdminNewsManager.tsx`):** Manages vehicles (including Minibus Levels 1–3), QR card printing/revocation (`QrTicketCard.tsx`), route distances, level-based official tariffs, scanners, schedules, and multilingual news publishing.
  - **Control Center (`ControlCenterDashboard.tsx`):** Live gate throughput KPIs, open vehicle visits, rejected QR security attempts, barrier state & 6-sensor safety telemetry, manual barrier override modal, and fault acknowledgment.
  - **Police & Traffic Compliance (`PoliceDashboard.tsx`):** Instant vehicle/driver verification lookup, fleet inspection monitor, and passenger report investigation workflow.
  - **Parcel & Logistics (`ParcelPortal.tsx`, `LogisticsWorkspace.tsx`):** 13-stage parcel tracking (`Request Submitted` through `Delivered`), fee estimator by weight/size/destination, payment recording (`Cash at Station`, `Telebirr`, `CBE Birr`, `Chapa Digital`, `Bank Transfer`), and OTP-verified recipient handover.

### 9.2 Streamlined Passenger Experience (Current Production UI)
Recent UX refinements ensure high clarity and low visual noise across public passenger screens:
1. **Check From Home (`CheckFromHomeDashboard.tsx`):**
   - Presents live SSE connection status (`live` / `connecting` / `delayed`), last sync time in EAT, and real-time counters (`confirmedInsideCount`, `confirmedEnteredLastHour`, `confirmedExitedLastHour`).
   - Provides clean filtering by **Departure Station**, **Destination search**, **Vehicle Class** (`All`, `Minibus`, `Bus`), **Minibus Level** (`All Levels`, `Level 1`, `Level 2`, `Level 3`), **Operational Status**, and a **Privacy-Safe Plate Toggle**.
   - Redundant header titles, regional shortcut pills, and background scene switcher bars were removed so travelers immediately reach live inside-station availability cards and destination summaries.
2. **Station Tab (`PassengerPortal.tsx`):**
   - Focused exclusively on **Official Tariffs & Distances**, displaying verified highway distances (`km`), route duration, vehicle type, **Minibus Level 1–3** fare tiers in ETB, authority reference, and effective dates.
3. **Clean Safety Posture Across UI Portals:**
   - Emergency SOS triggers and banners have been removed across public, driver, control center, admin, and police UI portals to keep station operations focused on gate control, schedules, tariffs, and parcel logistics.
4. **Live Displays (`GateDisplayBoard.tsx`, `VehicleOccupancyBoard.tsx`):**
   - Concise terminal departure boards showing boarding gates, capacity bars (`Available`, `Nearly Full`, `Full`), occupancy provenance (`Live Verified` vs `Manual Update`), and recent gate entry/exit activity.

### 9.3 Multilingual & Localization Architecture (`src/i18n/translations.ts`)
Every navigation label, status badge (`StatusText.tsx`), tariff header, form prompt, and news post supports real-time switching across **English (`en`)**, **Afaan Oromo (`om`)**, and **Amharic (`am`)**, synchronized to user profiles via `PATCH /api/auth/preferences` and local browser storage.

---

<div style="page-break-after: always;"></div>

## Page 10: Verification, Testing Matrix, Deployment Runbook & Operations

### 10.1 Automated & Hardware Verification Matrix
Before commissioning any terminal lane or deploying updates, the engineering workflow (`docs/TESTING_AND_DEPLOYMENT.md`) validates software compilation, database invariants, and physical hardware interlocks:

| Test Category | Verification Procedure | Expected Pass Criterion |
| :--- | :--- | :--- |
| **Build & Type Safety** | `npm run build` (`vite build`) & `npm run lint` (`tsc --noEmit`) | Zero TypeScript or bundler errors across SPA and Express modules |
| **Atomic Concurrency** | Simultaneous `POST /api/v1/gate/scans` calls with same `event_id` or double `Entry` scans | Exactly 1 `OPEN` `vehicle_visits` row created; second scan returns `DUPLICATE` or `REJECTED` |
| **Revoked QR Security** | Rotate vehicle QR (`v1 -> v2`), then scan `v1` at Entry Gate | HTTP `403`, `decision = 'REJECTED'`, `barrierCommand = 'KEEP_CLOSED'`, logged in `gate_security_attempts` |
| **Minibus Level & Tariff** | Register Level 1, 2, and 3 minibuses on shared route with distinct tariffs; scan Entry Gate | Public feed & Check From Home filter accurately display each level's specific ETB fare |
| **Hardware E-Stop Interlock** | Trigger `DI 2 = 1` on Modbus PLC, then scan valid `ACTIVE` QR | Server authorizes visit or edge blocks pulse; `IsolatedBarrierController` refuses coil write (`FAULT`) |
| **Command TTL & Cooldown** | Delay barrier command > `15s` or send two valid commands within `8s` | Expired command marked `EXPIRED`; second command blocked (`Cooldown active`) |
| **Offline Fail-Closed** | Disconnect WAN Ethernet on edge controller and scan valid QR | Scan queued in SQLite; barrier remains **CLOSED**; batch sync reconciles visits with `KEEP_CLOSED` |

### 10.2 Production Deployment Runbook
1. **Database Provisioning (Supabase / PostgreSQL):**
   - Execute `database/001_schema.sql`, `database/002_rls_policies.sql`, and `database/003_automatic_gate_access_control.sql` in exact numerical order.
   - Verify `supabase_realtime` publication includes `vehicle_visits`, `scan_events`, `gate_devices`, and `barrier_commands`.
2. **Backend Services:**
   - **Live Integrated Runtime:** Configure `.env` (`PORT=3000`, `AUTH_SECRET`), install packages (`npm install`), build SPA (`npm run build`), and start via `npm start` (`node server.ts` or `tsx server.ts`).
   - **Production FastAPI Cluster:** Configure `DATABASE_URL`, `JWT_SECRET`, and `BARRIER_COMMAND_HMAC_SECRET` in `fastapi-backend/.env` and launch `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4` behind TLS (`Nginx`/`Caddy`).
   - **Next.js Admin Shell:** Set `NEXT_PUBLIC_FASTAPI_BASE_URL` and Supabase client keys in `nextjs-frontend/.env.local` and deploy `next build && next start`.
3. **Edge Gate Controller (`edge-controller/`):**
   - Provision one Linux IPC / Raspberry Pi per lane inside a DIN-rail enclosure backed by an online UPS (`>= 60 min` runtime).
   - Register the gate device in Admin Dashboard to obtain `GATE_DEVICE_CODE` and `GATE_API_KEY` (stored in `/etc/adama-edge/edge.env` with `chmod 600`).
   - Install service unit `edge-controller/systemd/adama-gate-controller.service` and enable via `systemctl enable --now adama-gate-controller`.

### 10.3 Standard Operating Procedures (SOPs) & Maintenance
- **Daily Shift Check:** Verify all active lanes show green `ONLINE` heartbeats (`< 30s` age), `barrier_state = CLOSED`, and `offline_queue_depth = 0` in the Control Center.
- **Laminated QR Card Replacement:** If a windshield QR sticker is damaged, immediately issue **Revoke & Replace QR**—never reprint a revoked version—and inspect `Rejected QR Scans` for unauthorized reuse attempts.
- **Safety Incident Handling:** If an operator presses the mushroom E-Stop (`DI 2`), technicians must physically clear the lane, release the physical latch, inspect photocell alignment (`DI 1 = 1`), and execute **Acknowledge Fault** in the Control Center before resuming automated openings.
- **Data Backup & Retention:** Schedule automated daily `pg_dump` snapshots (or Supabase PITR) alongside daily archival of `data/` JSON snapshots when running the Express server, retaining `audit_logs` and `scan_events` for regulatory transportation audits.
