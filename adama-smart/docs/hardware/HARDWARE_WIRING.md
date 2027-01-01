# Adama Smart Station — Hardware Wiring & Barrier Safety Architecture

## 1. Safety-First Isolation Principle
**NEVER** connect a general-purpose relay, GPIO pin, or edge computer output directly to the barrier motor AC/DC power lines.

All gate actuation MUST pass through an **opto-isolated dry-contact relay module** wired solely to the barrier manufacturer's **low-voltage OPEN command input**, while preserving all native safety interlocks inside the barrier controller cabinet.

## 2. System Block & Wiring Diagram

```text
+---------------------------+        HTTPS / TLS 1.3         +-----------------------------+
| Cloud Application Tier    |<------------------------------>| Industrial Edge Computer    |
| (Supabase + FastAPI)      |   Device Auth + HMAC Commands  | (Linux IPC, Fanless DIN)    |
+---------------------------+                                +-----------------------------+
                                                                |       |          |
           +----------------------------------------------------+       |          |
           | Ethernet LAN (VLAN 20)                                     | USB      | Modbus TCP
           v                                                            v          v
+------------------------+                                 +----------------+  +---------------------------+
| Fixed Ethernet QR      |                                 | Backup USB     |  | Opto-Isolated Relay & DI  |
| Scanner Pedestal       |                                 | Handheld       |  | Module (24V DC Supply)    |
| (IP65, TCP Port 9001)  |                                 | Scanner        |  +---------------------------+
+------------------------+                                 +----------------+     | Dry-Contact   ^ Discrete
                                                                                  | OPEN Pulse    | Safety DI
                                                                                  v (600ms NO)    |
                                                                      +-------------------------------------+
                                                                      | Approved Barrier Gate Controller    |
                                                                      |  - Terminal OPEN (NO Dry Contact)   |
                                                                      |  - Terminal COM                     |
                                                                      |  - Safety Loop Detector (NC)        |
                                                                      |  - IR Photocell Beam (NC)           |
                                                                      |  - Emergency Stop Mushroom (NC)     |
                                                                      |  - Manual Key Mechanical Release    |
                                                                      |  - Limit Switches (Open / Closed)   |
                                                                      +-------------------------------------+
                                                                                  |
                                                                                  v (Manufacturer Internal)
                                                                          24V/230V Barrier Motor
```

## 3. Terminal & Signal Mapping (Entry Gate A & Exit Gate B)

| Edge Modbus Channel | Signal Type | Connected Barrier Controller Terminal | Normal / Safe State | Fault / Fail-Closed Action |
|---|---|---|---|---|
| `DO Coil 0` | Opto-Isolated Dry Contact (`NO` + `COM`) | `OPEN` + `GND/COM` | Open circuit (`0`) | Pulsed `600 ms` ONLY on valid HMAC command |
| `DI 0` | Dry Contact Input | Inductive Vehicle Loop Relay | `0` = Clear, `1` = Vehicle Present | Logged in heartbeat telemetry |
| `DI 1` | Dry Contact Input (`NC` fail-safe) | IR Safety Photocell Beam | `1` = Beam Clear, `0` = Obstructed | Prevents closing on vehicle; blocks if faulted |
| `DI 2` | Dry Contact Input (`NC` fail-safe) | Gate Pedestal Emergency Stop | `0` = Normal, `1` = E-Stop Pressed | Immediate software & hardware `KEEP_CLOSED` lock |
| `DI 3` | Dry Contact Input | Manual Key Release Microswitch | `0` = Locked, `1` = Manual Release | Blocks automated motor pulse & logs event |
| `DI 4` | Dry Contact Input | Boom Upper Limit Switch | `1` = Fully Open | Updates dashboard `BARRIER: OPEN` |
| `DI 5` | Dry Contact Input | Boom Lower Limit Switch | `1` = Fully Closed | Updates dashboard `BARRIER: CLOSED` |

## 4. Physical Power & Surge Protection
- Power the industrial edge PC, Ethernet switch, fixed QR scanner, and 24V DC relay module from an online **UPS (minimum 30-minute runtime)** inside a NEMA-4 / IP65 ventilated gate cabinet.
- Install Ethernet surge arresters on outdoor scanner runs and keep barrier motor power (`230V AC`) physically separated from `24V DC` logic conduits.
- If the edge controller or network loses power, the barrier controller **remains closed**; operators use the mechanical key release per station emergency SOP, and every manual override is logged once power/network restores.
