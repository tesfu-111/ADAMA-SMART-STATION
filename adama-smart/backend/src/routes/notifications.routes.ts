import { Router } from 'express';
import * as notificationsController from '../controllers/notifications.controller';
import { requireAuth } from '../middleware/auth';

export const notificationsRouter = Router();

notificationsRouter.get('/api/notifications', requireAuth, notificationsController.listNotifications);
notificationsRouter.post('/api/notifications/read-all', requireAuth, notificationsController.markAllNotificationsRead);
