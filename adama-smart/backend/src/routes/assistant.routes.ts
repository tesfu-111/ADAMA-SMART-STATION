import { Router } from 'express';
import * as assistantController from '../controllers/assistant.controller';

export const assistantRouter = Router();

assistantRouter.post('/api/assistant/chat', assistantController.chatWithAssistant);
assistantRouter.post('/api/translate', assistantController.translateTexts);
