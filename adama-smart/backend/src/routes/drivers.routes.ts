import { Router } from 'express';
import * as driversController from '../controllers/drivers.controller';
import { requireRoles } from '../middleware/auth';

export const driversRouter = Router();

driversRouter.get('/api/driver/workspace', requireRoles('driver', 'station_admin', 'super_admin'), driversController.getDriverWorkspace);
driversRouter.post('/api/driver/trips/:id/status', requireRoles('driver', 'station_admin', 'super_admin'), driversController.updateTripStatus);
driversRouter.post('/api/driver/trips/:id/gps', requireRoles('driver', 'station_admin', 'super_admin'), driversController.updateTripGps);
driversRouter.post('/api/trips/:id/occupancy', requireRoles('driver', 'station_admin', 'super_admin'), driversController.updateTripOccupancy);
