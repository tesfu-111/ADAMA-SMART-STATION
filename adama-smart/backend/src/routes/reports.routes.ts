import { Router } from 'express';
import * as reportsController from '../controllers/reports.controller';
import { requireAuth, requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const reportsRouter = Router();

reportsRouter.get('/api/reports', requireAuth, reportsController.listReports);
reportsRouter.post('/api/reports', rateLimit(20, 60_000), reportsController.createReport);
reportsRouter.patch('/api/reports/:id', requireRoles('city_police', 'traffic_police', 'station_admin', 'super_admin'), reportsController.updateReport);
reportsRouter.get('/api/police/lookup', requireRoles('city_police', 'traffic_police', 'station_admin', 'super_admin'), reportsController.lookupVehicleOrDriver);
reportsRouter.get('/api/police/fleet-monitor', requireRoles('city_police', 'traffic_police', 'super_admin'), reportsController.getFleetMonitor);
