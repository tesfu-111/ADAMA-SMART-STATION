import { Router } from 'express';
import * as systemController from '../controllers/system.controller';

export const systemRouter = Router();

systemRouter.get('/api/export/:target', systemController.exportProject);
systemRouter.get('/api/health', systemController.getHealth);
systemRouter.get('/api', systemController.getRoot);
