import { Router } from 'express';
import * as parcelsController from '../controllers/parcels.controller';
import { requireAuth, requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const parcelsRouter = Router();

parcelsRouter.get('/api/parcels/pricing', parcelsController.listParcelPricing);
parcelsRouter.post('/api/parcels/estimate', parcelsController.estimateParcelPrice);
parcelsRouter.get('/api/parcels/track/:code', rateLimit(60, 60_000), parcelsController.trackParcel);
parcelsRouter.get('/api/parcels/mine', requireAuth, parcelsController.listMyParcels);
parcelsRouter.post('/api/parcels', requireAuth, rateLimit(20, 60_000), parcelsController.createParcel);
parcelsRouter.post('/api/parcels/:id/pay', requireAuth, parcelsController.payForParcel);
parcelsRouter.post('/api/parcels/:id/complaints', requireAuth, parcelsController.createParcelComplaint);
parcelsRouter.get('/api/parcels/operations', requireRoles('company_admin', 'driver', 'station_employee', 'station_admin', 'super_admin'), parcelsController.getParcelOperations);
parcelsRouter.post('/api/parcels/:id/accept-reject', requireRoles('company_admin', 'driver', 'station_admin', 'super_admin'), parcelsController.acceptOrRejectParcel);
parcelsRouter.post('/api/parcels/:id/assign', requireRoles('company_admin', 'station_admin', 'super_admin'), parcelsController.assignParcel);
parcelsRouter.post('/api/parcels/scan', requireRoles('driver', 'company_admin', 'station_employee', 'station_admin', 'super_admin'), parcelsController.scanParcel);
parcelsRouter.post('/api/parcels/:id/incident', requireRoles('driver', 'company_admin', 'station_employee', 'station_admin', 'super_admin'), parcelsController.reportParcelIncident);
parcelsRouter.post('/api/parcels/:id/recipient-otp', requireRoles('station_employee', 'station_admin', 'super_admin'), parcelsController.sendRecipientOtp);
parcelsRouter.post('/api/parcels/:id/release', requireRoles('station_employee', 'station_admin', 'super_admin'), parcelsController.releaseParcel);
parcelsRouter.post('/api/parcels/pricing', requireRoles('station_admin', 'super_admin'), parcelsController.createParcelPricing);
parcelsRouter.patch('/api/parcels/pricing/:id', requireRoles('station_admin', 'super_admin'), parcelsController.updateParcelPricing);
parcelsRouter.patch('/api/parcels/complaints/:id', requireRoles('station_admin', 'super_admin', 'company_admin'), parcelsController.updateParcelComplaint);
