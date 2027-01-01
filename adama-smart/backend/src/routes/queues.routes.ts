import { Router } from 'express';
import * as queuesController from '../controllers/queues.controller';
import { requireAuth, requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const queuesRouter = Router();

queuesRouter.get('/api/queues', requireAuth, queuesController.listQueues);
queuesRouter.post('/api/queues/join', rateLimit(25, 60_000), queuesController.joinQueue);
queuesRouter.post('/api/queues/call-next', requireRoles('driver', 'station_admin', 'super_admin'), queuesController.callNextInQueue);
queuesRouter.post('/api/queues/:id/status', requireRoles('driver', 'station_admin', 'super_admin'), queuesController.updateQueueStatus);
