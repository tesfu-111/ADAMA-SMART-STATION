import { Router } from 'express';
import * as exitFeesController from '../controllers/exitFees.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const exitFeesRouter = Router();

exitFeesRouter.get('/api/exit-fees/rules', exitFeesController.listExitFeeRules);
exitFeesRouter.get('/api/driver/wallet', requireRoles('driver', 'super_admin', 'station_admin', 'station_employee'), exitFeesController.getDriverWallet);
exitFeesRouter.post('/api/driver/wallet/top-up', requireRoles('driver', 'super_admin', 'station_admin'), rateLimit(40, 60_000), exitFeesController.topUpDriverWallet);
exitFeesRouter.post('/api/gate/exit-tickets/:ticketId/reprint', requireRoles('driver', 'super_admin', 'station_admin', 'station_employee'), exitFeesController.reprintExitTicket);
exitFeesRouter.post('/api/police/exit-tickets/verify', requireRoles('traffic_police', 'city_police', 'super_admin', 'station_admin'), exitFeesController.verifyExitTicket);
exitFeesRouter.get('/api/admin/exit-fees/overview', requireRoles('super_admin', 'station_admin', 'station_employee'), exitFeesController.getExitFeeOverview);
exitFeesRouter.post('/api/admin/exit-fees/rules', requireRoles('super_admin', 'station_admin'), exitFeesController.saveExitFeeRule);
exitFeesRouter.post('/api/admin/exit-fees/wallets/office-top-up', requireRoles('super_admin', 'station_admin', 'station_employee'), exitFeesController.officeTopUpWallet);
exitFeesRouter.post('/api/admin/exit-tickets/:ticketId/refund', requireRoles('super_admin', 'station_admin', 'station_employee'), exitFeesController.refundExitFeeTicket);
exitFeesRouter.get('/api/admin/exit-fees/report.csv', requireRoles('super_admin', 'station_admin', 'station_employee'), exitFeesController.downloadExitFeeReport);
