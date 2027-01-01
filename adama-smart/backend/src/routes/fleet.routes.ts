import { Router } from 'express';
import * as fleetController from '../controllers/fleet.controller';
import { requireRoles } from '../middleware/auth';

export const fleetRouter = Router();

fleetRouter.get('/api/admin/overview', requireRoles('station_admin', 'company_admin', 'super_admin', 'traffic_police', 'city_police'), fleetController.getAdminOverview);
fleetRouter.post('/api/admin/vehicles', requireRoles('station_admin', 'company_admin', 'super_admin'), fleetController.createVehicle);
fleetRouter.patch('/api/admin/vehicles/:id', requireRoles('station_admin', 'company_admin', 'super_admin'), fleetController.updateVehicle);
fleetRouter.post('/api/admin/vehicles/:id/revoke-qr', requireRoles('station_admin', 'super_admin'), fleetController.revokeVehicleQr);
fleetRouter.patch('/api/admin/vehicles/:id/verify', requireRoles('station_admin', 'super_admin'), fleetController.verifyVehicle);
fleetRouter.post('/api/admin/drivers', requireRoles('station_admin', 'company_admin', 'super_admin'), fleetController.createDriver);
fleetRouter.patch('/api/admin/drivers/:id/verify', requireRoles('station_admin', 'super_admin'), fleetController.verifyDriver);
fleetRouter.post('/api/admin/companies', requireRoles('station_admin', 'super_admin'), fleetController.createCompany);
fleetRouter.patch('/api/admin/companies/:id/verify', requireRoles('station_admin', 'super_admin'), fleetController.verifyCompany);
