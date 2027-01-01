import { Router } from 'express';
import * as gateController from '../controllers/gate.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const gateRouter = Router();

gateRouter.get('/api/gate-access/dashboard', requireRoles('station_admin', 'super_admin', 'station_employee', 'company_admin', 'city_police', 'traffic_police'), gateController.getGateDashboard);
gateRouter.get('/api/gate-access/logs', requireRoles('station_admin', 'super_admin', 'station_employee', 'company_admin', 'city_police', 'traffic_police', 'driver'), gateController.listGateLogs);
gateRouter.post('/api/gate-access/recognize-plate', requireRoles('station_admin', 'super_admin', 'station_employee'), rateLimit(20, 60_000), gateController.recognizePlate);
gateRouter.post('/api/gate/scans', rateLimit(120, 60_000), gateController.submitGateScan);
gateRouter.post('/api/gate/scans/sync', rateLimit(40, 60_000), gateController.syncOfflineGateScans);
gateRouter.post('/api/gate-access/scan', requireRoles('station_admin', 'super_admin', 'driver'), rateLimit(90, 60_000), gateController.submitLegacyGateScan);
