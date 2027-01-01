import { Router } from 'express';
import * as controlCenterController from '../controllers/controlCenter.controller';
import { requireRoles } from '../middleware/auth';

export const controlCenterRouter = Router();

controlCenterRouter.get('/api/control-center/summary', requireRoles('station_admin', 'city_police', 'traffic_police', 'super_admin'), controlCenterController.getControlCenterSummary);
