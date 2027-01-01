import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';

export const authRouter = Router();

authRouter.post('/api/auth/login', rateLimit(25, 60_000), authController.login);
authRouter.post('/api/auth/2fa/verify', rateLimit(20, 60_000), authController.verifyTwoFactor);
authRouter.post('/api/auth/register', rateLimit(15, 60_000), authController.register);
authRouter.post('/api/auth/reset-password', rateLimit(10, 60_000), authController.resetPassword);
authRouter.get('/api/auth/social/providers', authController.listSocialProviders);
authRouter.get('/api/auth/social/url', rateLimit(30, 60_000), authController.getSocialSignInUrl);
authRouter.get(['/auth/callback/google', '/auth/callback/google/'], authController.googleCallback);
authRouter.post(['/auth/callback/apple', '/auth/callback/apple/'], authController.appleCallbackPost);
authRouter.get(['/auth/callback/apple', '/auth/callback/apple/'], authController.appleCallbackGet);
authRouter.post('/api/auth/social/exchange', rateLimit(30, 60_000), authController.exchangeSocialCode);
authRouter.post('/api/auth/logout', authController.logout);
authRouter.delete('/api/auth/account', requireAuth, authController.deleteAccount);
authRouter.get('/api/auth/me', requireAuth, authController.getCurrentUser);
authRouter.patch('/api/auth/preferences', requireAuth, authController.updatePreferences);
