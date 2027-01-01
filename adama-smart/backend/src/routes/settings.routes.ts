import { Router } from 'express';
import * as settingsController from '../controllers/settings.controller';
import { requireRoles } from '../middleware/auth';

export const settingsRouter = Router();

settingsRouter.post('/api/admin/facilities', requireRoles('station_admin', 'super_admin'), settingsController.createFacility);
settingsRouter.patch('/api/admin/facilities/:id/toggle', requireRoles('station_admin', 'super_admin'), settingsController.toggleFacility);
settingsRouter.post('/api/admin/announcements', requireRoles('station_admin', 'super_admin'), settingsController.createAnnouncement);
settingsRouter.patch('/api/admin/settings', requireRoles('station_admin', 'super_admin'), settingsController.updateSettings);
settingsRouter.post('/api/admin/users', requireRoles('super_admin', 'station_admin'), settingsController.createUser);
settingsRouter.patch('/api/admin/users/:id/status', requireRoles('super_admin', 'station_admin'), settingsController.updateUserStatus);
settingsRouter.post('/api/admin/users/:id/reset-2fa', requireRoles('super_admin'), settingsController.resetUserTwoFactor);
