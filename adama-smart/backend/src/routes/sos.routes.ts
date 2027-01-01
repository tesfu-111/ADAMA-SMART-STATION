import { Router } from 'express';
import * as sosController from '../controllers/sos.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const sosRouter = Router();

sosRouter.post('/api/sos', requireRoles('driver', 'station_admin', 'super_admin'), rateLimit(30, 60_000), sosController.createDriverSos);
sosRouter.post('/api/sos/passenger', rateLimit(25, 60_000), sosController.createPassengerSos);
sosRouter.get('/api/sos', requireRoles('city_police', 'station_admin', 'super_admin'), sosController.listSosAlerts);
sosRouter.post('/api/sos/:id/action', requireRoles('city_police', 'station_admin', 'super_admin', 'driver'), sosController.handleSosAction);
