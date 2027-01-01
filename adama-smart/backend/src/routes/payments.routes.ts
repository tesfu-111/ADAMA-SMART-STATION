import { Router } from 'express';
import * as paymentsController from '../controllers/payments.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const paymentsRouter = Router();

paymentsRouter.post('/api/webhooks/payments/:provider', paymentsController.handlePaymentWebhook);
paymentsRouter.post('/api/booking/manual-receipt', rateLimit(15, 60_000), paymentsController.submitManualReceipt);
paymentsRouter.get('/api/admin/receipts/:paymentId', requireRoles('station_employee', 'station_admin', 'super_admin'), paymentsController.viewReceipt);
paymentsRouter.get('/api/admin/payments/to-review', requireRoles('station_employee', 'station_admin', 'super_admin'), paymentsController.listPaymentsToReview);
paymentsRouter.post('/api/admin/payments/:paymentId/approve', requireRoles('station_employee', 'station_admin', 'super_admin'), paymentsController.approvePayment);
paymentsRouter.post('/api/admin/payments/:paymentId/reject', requireRoles('station_employee', 'station_admin', 'super_admin'), paymentsController.rejectPayment);
paymentsRouter.get('/api/admin/payment-settings', requireRoles('station_admin', 'super_admin'), paymentsController.getPaymentSettings);
paymentsRouter.put('/api/admin/payment-settings', requireRoles('station_admin', 'super_admin'), paymentsController.updatePaymentSettings);
paymentsRouter.get('/api/admin/booking-finance', requireRoles('station_admin', 'super_admin', 'station_employee'), paymentsController.getBookingFinance);
paymentsRouter.patch('/api/admin/refunds/:id', requireRoles('station_admin', 'super_admin', 'station_employee'), paymentsController.updateRefund);
