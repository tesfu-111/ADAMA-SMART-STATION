import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller';
import { rateLimit } from '../middleware/rateLimit';

export const bookingRouter = Router();

bookingRouter.get('/api/booking/availability', bookingController.getSeatAvailability);
bookingRouter.post('/api/booking/holds', rateLimit(30, 60_000), bookingController.createSeatHold);
bookingRouter.get('/api/booking/holds/:id', bookingController.getSeatHold);
bookingRouter.post('/api/booking/holds/:id/release', bookingController.releaseSeatHold);
bookingRouter.post('/api/booking/payments/initiate', rateLimit(30, 60_000), bookingController.initiatePayment);
bookingRouter.post('/api/booking/payments/confirm', rateLimit(30, 60_000), bookingController.confirmPayment);
bookingRouter.get('/api/booking/status/:holdId', bookingController.getBookingStatus);
