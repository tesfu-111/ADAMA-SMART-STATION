import { Router } from 'express';
import * as ticketsController from '../controllers/tickets.controller';
import { requireAuth, requireRoles } from '../middleware/auth';

export const ticketsRouter = Router();

ticketsRouter.get('/api/tickets/mine', requireAuth, ticketsController.listMyTickets);
ticketsRouter.post('/api/tickets', requireAuth, ticketsController.createTicket);
ticketsRouter.post('/api/tickets/:id/cancel', requireAuth, ticketsController.cancelTicket);
ticketsRouter.post('/api/tickets/verify', requireRoles('driver', 'station_admin', 'super_admin'), ticketsController.verifyTicket);
