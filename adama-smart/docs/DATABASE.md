# Database

The project uses PostgreSQL. The backend creates the tables by itself the first time it starts.

## How saving works

1. On start, the backend loads the tables into memory.
2. Controllers read and change that data through `getDb()`.
3. `saveDb(db)` finds which records changed and writes only those, in one transaction.
4. The user gets an answer only after PostgreSQL confirms the save. If saving fails, they see an error and the backend keeps retrying until the data is stored.

**Run only one backend for each database.** Each backend keeps its own copy in memory, so two would overwrite each other. For the same reason, stop the backend before you edit rows by hand.

## Tables

| Table | In the code | What it stores |
| --- | --- | --- |
| `station_settings` | `db.settings` | Station name, contacts, payment accounts (one row) |
| `users` | `db.users` | Accounts, roles and password hashes |
| `transport_companies` | `db.companies` | Transport companies |
| `vehicles` | `db.vehicles` | Buses and minibuses, with their QR codes |
| `drivers` | `db.drivers` | Drivers and licences |
| `routes` | `db.routes` | Routes and distances |
| `gates` | `db.gates` | Boarding gates |
| `schedules` | `db.schedules` | Trips: vehicle, driver, gate, time, reserved seats |
| `tickets` | `db.tickets` | Passenger tickets |
| `queue_entries` | `db.queues` | Boarding queue numbers |
| `tariffs` | `db.tariffs` | Official fares |
| `station_facilities` | `db.facilities` | Shops, toilets, offices on the station map |
| `announcements` | `db.announcements` | Short announcements |
| `passenger_reports` | `db.reports` | Passenger complaints and police cases |
| `emergency_alerts` | `db.sosAlerts` | SOS alerts |
| `lost_found_items` | `db.lostFound` | Lost and found items |
| `notifications` | `db.notifications` | In-app notifications |
| `audit_logs` | `db.auditLogs` | Who did what (last 500 actions) |
| `vehicle_gate_logs` | `db.vehicleGateLogs` | Every gate entry and exit |
| `gate_security_attempts` | `db.gateSecurityAttempts` | Rejected scans |
| `scanner_devices` | `db.scannerDevices` | Registered gate scanners |
| `vehicle_visits` | `db.vehicleVisits` | Time each vehicle spent in the station |
| `barrier_commands` | `db.barrierCommands` | Open and close commands sent to barriers |
| `device_error_logs` | `db.deviceErrorLogs` | Scanner and barrier faults |
| `news_posts` | `db.newsPosts` | News articles |
| `fare_history` | `db.fareHistory` | Past fare changes |
| `news_media` | `db.newsMedia` | Uploaded news images and PDFs (file details) |
| `parcel_shipments` | `db.parcels` | Parcels |
| `parcel_pricing_rules` | `db.parcelPricingRules` | Parcel prices per city |
| `parcel_payments` | `db.parcelPayments` | Parcel payments |
| `parcel_complaints` | `db.parcelComplaints` | Parcel complaints |
| `seat_holds` | `db.seatHolds` | Seats held during booking |
| `ticket_payments` | `db.ticketPayments` | Ticket payments and receipts |
| `refund_requests` | `db.refundRequests` | Refund requests |
| `exit_fee_rules` | `db.exitFeeRules` | Exit fee amounts |
| `driver_wallets` | `db.driverWallets` | Driver prepaid balances |
| `wallet_transactions` | `db.walletTransactions` | Wallet top-ups and charges |
| `exit_tickets` | `db.exitTickets` | Exit tickets |
| `cities` | `db.cities` | City guide pages |
| `city_routes` | `db.cityRoutes` | Routes shown on city pages |
| `counters` | `db.parcelCounter`, `db.exitTicketCounter` | Next parcel and exit ticket numbers |
| `schema_migrations` | | Which SQL files have already run |

Every table except the last two also has:

- `extra`: values that do not fit any column. It is normally empty.
- `sort_order`: keeps records in the order the app shows them.

Tables link by ID, for example `tickets.schedule_id` is the `id` of a row in `schedules`. The backend checks these links. PostgreSQL does not enforce them with foreign keys.

Uploaded images and receipts are files in `backend/data/`, not in PostgreSQL. Back up that folder too.

## Change a table

1. Create a new file in `backend/database/migrations/`, such as `002_add_vehicle_color.sql`:

   ```sql
   ALTER TABLE vehicles ADD COLUMN color TEXT;
   ```

2. Add the same column to the table in `backend/src/database/tables.ts`:

   ```ts
   { field: 'color', name: 'color', type: 'TEXT' },
   ```

3. Add `color?: string` to `Vehicle` in `backend/src/types/models.ts`.
4. Restart the backend. It runs the new file once.

Never edit a migration file that has already run. Add a new one.

## Useful commands

Open the database:

```bash
docker exec -it adama-smart-postgres psql -U adama_admin -d adama_smart_station
```

Save a backup:

```bash
docker exec adama-smart-postgres pg_dump -U adama_admin -d adama_smart_station -f /tmp/backup.sql
docker cp adama-smart-postgres:/tmp/backup.sql backup.sql
```

Try a query:

```sql
SELECT registration_number, vehicle_type, station_presence_status FROM vehicles;
```
