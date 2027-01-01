import { Router } from 'express';
import * as stationController from '../controllers/station.controller';

export const stationRouter = Router();

stationRouter.get('/api/public/station', stationController.getPublicStation);
stationRouter.get('/api/public/stream', stationController.streamStationUpdates);
