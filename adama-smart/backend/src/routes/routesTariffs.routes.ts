import { Router } from 'express';
import * as routesTariffsController from '../controllers/routesTariffs.controller';
import { requireRoles } from '../middleware/auth';

export const routesTariffsRouter = Router();

routesTariffsRouter.get('/api/destinations', routesTariffsController.listDestinations);
routesTariffsRouter.get('/api/admin/destinations-tariffs/overview', requireRoles('station_admin', 'super_admin', 'company_admin', 'traffic_police', 'city_police'), routesTariffsController.getTariffOverview);
routesTariffsRouter.post('/api/admin/destinations/calculate-distance', requireRoles('station_admin', 'super_admin'), routesTariffsController.calculateDistance);
routesTariffsRouter.post('/api/admin/routes', requireRoles('station_admin', 'super_admin'), routesTariffsController.createRoute);
routesTariffsRouter.patch('/api/admin/routes/:id', requireRoles('station_admin', 'super_admin'), routesTariffsController.updateRoute);
routesTariffsRouter.post('/api/admin/schedules', requireRoles('station_admin', 'super_admin'), routesTariffsController.createSchedule);
routesTariffsRouter.patch('/api/admin/gates/:id', requireRoles('station_admin', 'super_admin'), routesTariffsController.updateGate);
routesTariffsRouter.post('/api/admin/tariffs', requireRoles('station_admin', 'super_admin'), routesTariffsController.createTariff);
