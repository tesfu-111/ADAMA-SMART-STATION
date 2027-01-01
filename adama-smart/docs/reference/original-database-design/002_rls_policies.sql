-- Adama Smart Station Management & Passenger Information System
-- Supabase Row Level Security Policies (002_rls_policies.sql)

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE passenger_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE police_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_emergency_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE emergency_alert_delivery_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function to inspect caller role
CREATE OR REPLACE FUNCTION current_has_role(target_role TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid() AND role = target_role
  );
$$;

-- Profiles: users read/update own profile; station/super admin read all
CREATE POLICY profiles_self_or_admin ON profiles
  FOR SELECT USING (
    id = auth.uid() OR current_has_role('super_admin') OR current_has_role('station_admin')
  );

-- Private driver license documents: only the driver, their verified company, station_admin, police, or super_admin
CREATE POLICY driver_docs_restricted ON driver_documents
  FOR SELECT USING (
    current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR current_has_role('traffic_police')
    OR current_has_role('city_police')
    OR EXISTS (SELECT 1 FROM drivers d WHERE d.id = driver_documents.driver_id AND d.profile_id = auth.uid())
  );

-- Tickets: passengers only see their own tickets; station_admin & drivers can verify boarding
CREATE POLICY tickets_owner_or_staff ON tickets
  FOR SELECT USING (
    passenger_id = auth.uid()
    OR current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR current_has_role('driver')
  );

-- Driver Emergency SOS: strictly restricted to City Police, Super Admin, Station Emergency Desk, and the reporting Driver
-- Transport Company Admins and Passengers CANNOT access emergency police records
CREATE POLICY sos_strict_access ON driver_emergency_alerts
  FOR SELECT USING (
    current_has_role('city_police')
    OR current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR EXISTS (SELECT 1 FROM drivers d WHERE d.id = driver_emergency_alerts.driver_id AND d.profile_id = auth.uid())
  );

CREATE POLICY sos_police_update ON driver_emergency_alerts
  FOR UPDATE USING (
    current_has_role('city_police') OR current_has_role('super_admin')
  );

-- Police investigation notes: strictly Police & Super Admin only
CREATE POLICY police_cases_only ON police_cases
  FOR ALL USING (
    current_has_role('city_police')
    OR current_has_role('traffic_police')
    OR current_has_role('super_admin')
  );

-- Audit logs: Super Admin, Station Admin, and Police (for emergency audits)
CREATE POLICY audit_logs_restricted ON audit_logs
  FOR SELECT USING (
    current_has_role('super_admin')
    OR current_has_role('station_admin')
    OR current_has_role('city_police')
  );
