-- Adama Smart Station — Automatic Vehicle Access Control System
-- Supabase PostgreSQL Migration 003: Gate Hardware, Hashed QR Credentials,
-- Atomic Visit Lifecycle, Expiring Barrier Commands, and Realtime Publication.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Authorized Vehicle-to-Route Assignments
CREATE TABLE IF NOT EXISTS route_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_route_assignment_per_vehicle
  ON route_assignments(vehicle_id)
  WHERE is_active = true;

-- 2. Cryptographic QR Credentials (NEVER stores raw QR secrets; SHA-256 hash only)
CREATE TABLE IF NOT EXISTS qr_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL, -- Masked display preview only (e.g. VQR-••••8F2A)
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED', 'REPLACED')),
  issued_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_qr_per_vehicle
  ON qr_credentials(vehicle_id)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_qr_credentials_hash ON qr_credentials(token_hash);

-- 3. Physical Gate Devices (Fixed Ethernet Scanners, Backup USB Scanners, Edge Controllers)
CREATE TABLE IF NOT EXISTS gate_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  scanner_type TEXT NOT NULL CHECK (scanner_type IN ('Fixed Network', 'Handheld USB')),
  connection_interface TEXT NOT NULL CHECK (connection_interface IN ('Ethernet TCP', 'USB HID', 'USB Serial')),
  gate_direction TEXT NOT NULL CHECK (gate_direction IN ('Entry', 'Exit')),
  gate_checkpoint TEXT NOT NULL,
  assigned_route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  controller_host TEXT,
  device_secret_hash TEXT NOT NULL,
  secret_preview TEXT NOT NULL,
  barrier_enabled BOOLEAN NOT NULL DEFAULT true,
  barrier_state TEXT NOT NULL DEFAULT 'CLOSED' CHECK (barrier_state IN ('CLOSED', 'OPENING', 'OPEN', 'CLOSING', 'FAULT')),
  safety_sensors JSONB NOT NULL DEFAULT '{"vehicleLoopOccupied":false,"photocellClear":true,"emergencyStopPressed":false,"manualReleaseEngaged":false}'::jsonb,
  last_barrier_action_at TIMESTAMPTZ,
  last_fault_message TEXT,
  last_fault_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  last_scan_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Device Heartbeats & Error Logs
CREATE TABLE IF NOT EXISTS device_heartbeats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_device_id UUID NOT NULL REFERENCES gate_devices(id) ON DELETE CASCADE,
  barrier_state TEXT NOT NULL,
  safety_sensors JSONB NOT NULL DEFAULT '{}'::jsonb,
  cpu_temp_c NUMERIC(5,2),
  offline_queue_depth INTEGER NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_heartbeats_device_time
  ON device_heartbeats(gate_device_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS device_error_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_device_id UUID NOT NULL REFERENCES gate_devices(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARN', 'ERROR', 'CRITICAL')),
  error_code TEXT NOT NULL,
  message TEXT NOT NULL,
  acknowledged BOOLEAN NOT NULL DEFAULT false,
  acknowledged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Station Vehicle Visits (Enforces at most ONE OPEN visit per vehicle)
CREATE TABLE IF NOT EXISTS vehicle_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_code TEXT NOT NULL UNIQUE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  company_id UUID NOT NULL REFERENCES transport_companies(id) ON DELETE RESTRICT,
  route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  entry_event_id UUID,
  entry_gate_checkpoint TEXT NOT NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  exit_event_id UUID,
  exit_gate_checkpoint TEXT,
  exited_at TIMESTAMPTZ,
  dwell_minutes INTEGER
);

-- CRITICAL INVARIANT: A vehicle cannot have two simultaneous OPEN station visits
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_open_visit
  ON vehicle_visits(vehicle_id)
  WHERE status = 'OPEN';

CREATE INDEX IF NOT EXISTS idx_vehicle_visits_status_time
  ON vehicle_visits(status, entered_at DESC);

-- 6. Scan Events (Unique event_id prevents replay attacks; raw QR secret is NEVER stored)
CREATE TABLE IF NOT EXISTS scan_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE, -- Client/edge UUID idempotency key
  gate_device_id UUID REFERENCES gate_devices(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  qr_credential_id UUID REFERENCES qr_credentials(id) ON DELETE SET NULL,
  visit_id UUID REFERENCES vehicle_visits(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('Entry', 'Exit')),
  gate_checkpoint TEXT NOT NULL,
  scan_method TEXT NOT NULL DEFAULT 'Automatic QR' CHECK (scan_method IN ('Automatic QR', 'Manual Verification')),
  decision TEXT NOT NULL CHECK (decision IN ('AUTHORIZED', 'REJECTED')),
  rejection_reason TEXT,
  masked_credential_ref TEXT NOT NULL,
  synced_offline BOOLEAN NOT NULL DEFAULT false,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scan_events_processed ON scan_events(processed_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_events_vehicle ON scan_events(vehicle_id, processed_at DESC);

-- 7. Expiring Authenticated Barrier Commands
CREATE TABLE IF NOT EXISTS barrier_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  command_code TEXT NOT NULL UNIQUE,
  gate_device_id UUID NOT NULL REFERENCES gate_devices(id) ON DELETE CASCADE,
  scan_event_id UUID REFERENCES scan_events(id) ON DELETE SET NULL,
  command TEXT NOT NULL CHECK (command IN ('OPEN_GATE', 'KEEP_CLOSED')),
  source TEXT NOT NULL CHECK (source IN ('AUTO_SCAN', 'MANUAL_OVERRIDE', 'SAFETY_INTERLOCK')),
  execution_state TEXT NOT NULL DEFAULT 'PENDING' CHECK (execution_state IN ('PENDING', 'EXECUTED', 'EXPIRED', 'BLOCKED', 'FAULT')),
  idempotency_key TEXT NOT NULL UNIQUE,
  command_hmac TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  acknowledged_at TIMESTAMPTZ,
  authorized_by TEXT NOT NULL,
  reason TEXT,
  fault_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_barrier_commands_device_time
  ON barrier_commands(gate_device_id, issued_at DESC);

-- 8. Authorized Manual Barrier Overrides
CREATE TABLE IF NOT EXISTS manual_barrier_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_device_id UUID NOT NULL REFERENCES gate_devices(id) ON DELETE CASCADE,
  barrier_command_id UUID REFERENCES barrier_commands(id) ON DELETE SET NULL,
  operator_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  command TEXT NOT NULL CHECK (command IN ('OPEN_GATE', 'KEEP_CLOSED')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Atomic Scan Processing Stored Procedure (Serializable Vehicle Row Lock)
CREATE OR REPLACE FUNCTION process_gate_scan(
  p_event_id TEXT,
  p_gate_device_id UUID,
  p_token_hash TEXT,
  p_masked_ref TEXT,
  p_direction TEXT,
  p_synced_offline BOOLEAN DEFAULT false,
  p_captured_at TIMESTAMPTZ DEFAULT now(),
  p_command_hmac_secret TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_existing_event scan_events%ROWTYPE;
  v_device gate_devices%ROWTYPE;
  v_cred qr_credentials%ROWTYPE;
  v_vehicle vehicles%ROWTYPE;
  v_company transport_companies%ROWTYPE;
  v_assignment route_assignments%ROWTYPE;
  v_route routes%ROWTYPE;
  v_open_visit vehicle_visits%ROWTYPE;
  v_scan_id UUID;
  v_visit_id UUID;
  v_visit_code TEXT;
  v_dwell_min INTEGER;
  v_cmd_id UUID;
  v_cmd_code TEXT;
  v_expires_at TIMESTAMPTZ;
  v_barrier_cmd TEXT := 'KEEP_CLOSED';
  v_reason TEXT;
BEGIN
  -- Idempotency / replay protection
  SELECT * INTO v_existing_event FROM scan_events WHERE event_id = p_event_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'idempotentReplay', true,
      'decision', v_existing_event.decision,
      'scanEventId', v_existing_event.id,
      'visitId', v_existing_event.visit_id,
      'barrierCommand', 'KEEP_CLOSED',
      'reason', COALESCE(v_existing_event.rejection_reason, 'Duplicate event_id acknowledged without re-opening barrier.')
    );
  END IF;

  SELECT * INTO v_device FROM gate_devices WHERE id = p_gate_device_id FOR UPDATE;
  IF NOT FOUND OR v_device.status <> 'Active' THEN
    RAISE EXCEPTION 'Gate device not found or disabled';
  END IF;

  IF p_direction <> v_device.gate_direction THEN
    v_reason := format('Scanner %s is locked to %s gate only', v_device.device_code, v_device.gate_direction);
    INSERT INTO scan_events(event_id, gate_device_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  SELECT * INTO v_cred FROM qr_credentials WHERE token_hash = p_token_hash;
  IF NOT FOUND THEN
    v_reason := 'Unregistered QR credential rejected';
    INSERT INTO scan_events(event_id, gate_device_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  IF v_cred.status <> 'ACTIVE' THEN
    v_reason := format('Revoked or inactive QR credential (v%s)', v_cred.version);
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_cred.vehicle_id, v_cred.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  -- Lock vehicle row to serialize concurrent entry/exit scans
  SELECT * INTO v_vehicle FROM vehicles WHERE id = v_cred.vehicle_id FOR UPDATE;
  SELECT * INTO v_company FROM transport_companies WHERE id = v_vehicle.company_id;
  IF v_vehicle.verification_status <> 'Verified' OR v_company.verification_status <> 'Verified' THEN
    v_reason := format('Vehicle %s or company is not verified', v_vehicle.registration_number);
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  SELECT * INTO v_assignment FROM route_assignments WHERE vehicle_id = v_vehicle.id AND is_active = true;
  IF NOT FOUND THEN
    v_reason := format('Vehicle %s has no active route assignment', v_vehicle.registration_number);
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  SELECT * INTO v_route FROM routes WHERE id = v_assignment.route_id AND status = 'Active';
  IF NOT FOUND THEN
    v_reason := 'Assigned route is suspended';
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  SELECT * INTO v_open_visit FROM vehicle_visits WHERE vehicle_id = v_vehicle.id AND status = 'OPEN' FOR UPDATE;

  IF p_direction = 'Entry' AND FOUND THEN
    v_reason := format('Vehicle %s already has an open visit (%s)', v_vehicle.registration_number, v_open_visit.visit_code);
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, visit_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, v_open_visit.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  IF p_direction = 'Exit' AND NOT FOUND THEN
    v_reason := format('Vehicle %s has no open station visit to close', v_vehicle.registration_number);
    INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, direction, gate_checkpoint, decision, rejection_reason, masked_credential_ref, synced_offline, captured_at)
    VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, p_direction, v_device.gate_checkpoint, 'REJECTED', v_reason, p_masked_ref, p_synced_offline, p_captured_at)
    RETURNING id INTO v_scan_id;
    RETURN jsonb_build_object('authorized', false, 'decision', 'REJECTED', 'barrierCommand', 'KEEP_CLOSED', 'scanEventId', v_scan_id, 'reason', v_reason);
  END IF;

  IF p_direction = 'Entry' THEN
    v_visit_code := 'VST-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 6));
    INSERT INTO vehicle_visits(visit_code, vehicle_id, driver_id, company_id, route_id, status, entry_gate_checkpoint, entered_at)
    VALUES (v_visit_code, v_vehicle.id, v_assignment.driver_id, v_vehicle.company_id, v_route.id, 'OPEN', v_device.gate_checkpoint, p_captured_at)
    RETURNING id INTO v_visit_id;
  ELSE
    v_visit_id := v_open_visit.id;
    v_visit_code := v_open_visit.visit_code;
    v_dwell_min := GREATEST(0, floor(extract(epoch FROM (p_captured_at - v_open_visit.entered_at)) / 60)::INTEGER);
    UPDATE vehicle_visits
      SET status = 'CLOSED',
          exit_gate_checkpoint = v_device.gate_checkpoint,
          exited_at = p_captured_at,
          dwell_minutes = v_dwell_min
    WHERE id = v_open_visit.id;
  END IF;

  INSERT INTO scan_events(event_id, gate_device_id, vehicle_id, qr_credential_id, visit_id, direction, gate_checkpoint, decision, masked_credential_ref, synced_offline, captured_at)
  VALUES (p_event_id, p_gate_device_id, v_vehicle.id, v_cred.id, v_visit_id, p_direction, v_device.gate_checkpoint, 'AUTHORIZED', p_masked_ref, p_synced_offline, p_captured_at)
  RETURNING id INTO v_scan_id;

  IF p_direction = 'Entry' THEN
    UPDATE vehicle_visits SET entry_event_id = v_scan_id WHERE id = v_visit_id;
  ELSE
    UPDATE vehicle_visits SET exit_event_id = v_scan_id WHERE id = v_visit_id;
  END IF;

  -- Never open barrier automatically from stale offline-synced events or when E-stop/FAULT is active
  IF NOT p_synced_offline
     AND v_device.barrier_enabled
     AND v_device.barrier_state <> 'FAULT'
     AND COALESCE((v_device.safety_sensors->>'emergencyStopPressed')::BOOLEAN, false) = false THEN
    v_barrier_cmd := 'OPEN_GATE';
  END IF;

  v_cmd_code := 'BCMD-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));
  v_expires_at := now() + interval '15 seconds';
  INSERT INTO barrier_commands(command_code, gate_device_id, scan_event_id, command, source, execution_state, idempotency_key, command_hmac, expires_at, authorized_by, reason)
  VALUES (
    v_cmd_code,
    p_gate_device_id,
    v_scan_id,
    v_barrier_cmd,
    'AUTO_SCAN',
    CASE WHEN v_barrier_cmd = 'OPEN_GATE' THEN 'PENDING' ELSE 'BLOCKED' END,
    p_event_id,
    encode(hmac(v_cmd_code || '|' || v_device.device_code || '|' || v_barrier_cmd || '|' || p_event_id, p_command_hmac_secret, 'sha256'), 'hex'),
    v_expires_at,
    v_device.device_code,
    format('%s authorized for %s (%s)', p_direction, v_vehicle.registration_number, v_route.name)
  )
  RETURNING id INTO v_cmd_id;

  UPDATE gate_devices
    SET last_seen_at = now(),
        last_scan_count = last_scan_count + 1,
        last_barrier_action_at = CASE WHEN v_barrier_cmd = 'OPEN_GATE' THEN now() ELSE last_barrier_action_at END
  WHERE id = p_gate_device_id;

  RETURN jsonb_build_object(
    'authorized', true,
    'decision', 'AUTHORIZED',
    'direction', p_direction,
    'vehicleStatus', CASE WHEN p_direction = 'Entry' THEN 'INSIDE STATION' ELSE 'DEPARTED' END,
    'vehiclePlate', v_vehicle.registration_number,
    'routeName', v_route.name,
    'visitId', v_visit_id,
    'visitCode', v_visit_code,
    'scanEventId', v_scan_id,
    'barrierCommandId', v_cmd_id,
    'barrierCommandCode', v_cmd_code,
    'barrierCommand', v_barrier_cmd,
    'expiresAt', v_expires_at
  );
END;
$$;

-- 10. Row-Level Security Policies
ALTER TABLE route_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE gate_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE barrier_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE manual_barrier_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY gate_ops_admin_select ON vehicle_visits
  FOR SELECT USING (
    current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR current_has_role('city_police')
    OR current_has_role('traffic_police')
  );

CREATE POLICY scan_events_admin_select ON scan_events
  FOR SELECT USING (
    current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR current_has_role('city_police')
    OR current_has_role('traffic_police')
  );

CREATE POLICY barrier_commands_admin_select ON barrier_commands
  FOR SELECT USING (
    current_has_role('super_admin') OR current_has_role('station_admin')
  );

-- 11. Enable Supabase Realtime on Live Gate Tables
ALTER PUBLICATION supabase_realtime ADD TABLE vehicle_visits;
ALTER PUBLICATION supabase_realtime ADD TABLE scan_events;
ALTER PUBLICATION supabase_realtime ADD TABLE gate_devices;
ALTER PUBLICATION supabase_realtime ADD TABLE barrier_commands;
