import { Router } from 'express';
import * as lostFoundController from '../controllers/lostFound.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const lostFoundRouter = Router();

lostFoundRouter.post('/api/lost-found', rateLimit(20, 60_000), lostFoundController.createLostFoundItem);
lostFoundRouter.patch('/api/lost-found/:id', requireRoles('station_admin', 'super_admin'), lostFoundController.updateLostFoundItem);
lostFoundRouter.post('/api/lost-found/:id/match', requireRoles('station_admin', 'super_admin'), lostFoundController.matchLostFoundItem);
