import { Router } from 'express';
import * as newsController from '../controllers/news.controller';
import { requireRoles } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const newsRouter = Router();

newsRouter.get('/api/news', newsController.listPublicNews);
newsRouter.get('/api/news/media/:id', newsController.getNewsMedia);
newsRouter.get('/api/news/:idOrSlug', newsController.getNewsPost);
newsRouter.get('/api/admin/news', requireRoles('station_admin', 'super_admin'), newsController.listAdminNews);
newsRouter.post('/api/admin/news/upload', requireRoles('station_admin', 'super_admin'), rateLimit(40, 60_000), newsController.uploadNewsMedia);
newsRouter.post('/api/admin/news', requireRoles('station_admin', 'super_admin'), newsController.createNewsPost);
newsRouter.patch('/api/admin/news/:id', requireRoles('station_admin', 'super_admin'), newsController.updateNewsPost);
newsRouter.delete('/api/admin/news/:id', requireRoles('station_admin', 'super_admin'), newsController.deleteNewsPost);
