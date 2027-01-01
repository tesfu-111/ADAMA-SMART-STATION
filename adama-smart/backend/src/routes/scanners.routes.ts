import { Router } from 'express';
import * as scannersController from '../controllers/scanners.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const scannersRouter = Router();

scannersRouter.get('/api/admin/scanners', requireRoles('station_admin', 'super_admin', 'city_police', 'traffic_police'), scannersController.listScanners);
scannersRouter.post('/api/admin/scanners', requireRoles('station_admin', 'super_admin'), scannersController.createScanner);
scannersRouter.patch('/api/admin/scanners/:id', requireRoles('station_admin', 'super_admin'), scannersController.updateScanner);
scannersRouter.post('/api/admin/scanners/:id/rotate-key', requireRoles('station_admin', 'super_admin'), scannersController.rotateScannerKey);
scannersRouter.post('/api/gate/devices/heartbeat', rateLimit(180, 60_000), scannersController.receiveDeviceHeartbeat);
scannersRouter.post('/api/gate/barriers/:deviceId/manual-override', requireRoles('station_admin', 'super_admin', 'station_employee'), scannersController.overrideBarrier);
scannersRouter.post('/api/gate/barriers/:deviceId/ack-fault', requireRoles('station_admin', 'super_admin', 'station_employee'), scannersController.acknowledgeBarrierFault);
scannersRouter.post('/api/gate/barriers/:deviceId/report-fault', requireRoles('station_admin', 'super_admin', 'station_employee'), scannersController.reportBarrierFault);
scannersRouter.post('/api/gate/commands/:commandId/ack', rateLimit(180, 60_000), scannersController.acknowledgeBarrierCommand);
