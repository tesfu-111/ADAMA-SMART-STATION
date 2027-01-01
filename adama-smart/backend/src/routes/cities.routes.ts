import { Router } from 'express';
import * as citiesController from '../controllers/cities.controller';
import { requireRoles } from '../middleware/auth';

export const citiesRouter = Router();

citiesRouter.get('/api/public/cities', citiesController.listPublicCities);
citiesRouter.get('/api/public/cities/:slug', citiesController.getPublicCity);
citiesRouter.get('/api/public/city-media/:filename', citiesController.getCityMedia);
citiesRouter.post('/api/admin/cities/upload-mayor-photo', requireRoles('station_admin', 'super_admin'), citiesController.uploadMayorPhoto);
citiesRouter.post('/api/admin/cities/upload-photo', requireRoles('station_admin', 'super_admin'), citiesController.uploadCityPhoto);
citiesRouter.get('/api/admin/cities', requireRoles('station_admin', 'super_admin'), citiesController.listAdminCities);
citiesRouter.post('/api/admin/cities', requireRoles('station_admin', 'super_admin'), citiesController.createCity);
citiesRouter.put('/api/admin/cities/:id', requireRoles('station_admin', 'super_admin'), citiesController.updateCity);
citiesRouter.post('/api/admin/cities/:id/photos', requireRoles('station_admin', 'super_admin'), citiesController.addCityPhoto);
citiesRouter.delete('/api/admin/cities/:id/photos/:photoId', requireRoles('station_admin', 'super_admin'), citiesController.deleteCityPhoto);
citiesRouter.post('/api/admin/cities/:id/change-mayor', requireRoles('station_admin', 'super_admin'), citiesController.changeMayor);
citiesRouter.delete('/api/admin/cities/:id', requireRoles('station_admin', 'super_admin'), citiesController.deleteCity);
citiesRouter.post('/api/admin/cities/:id/routes', requireRoles('station_admin', 'super_admin'), citiesController.createCityRoute);
citiesRouter.put('/api/admin/city-routes/:routeId', requireRoles('station_admin', 'super_admin'), citiesController.updateCityRoute);
citiesRouter.delete('/api/admin/city-routes/:routeId', requireRoles('station_admin', 'super_admin'), citiesController.deleteCityRoute);
