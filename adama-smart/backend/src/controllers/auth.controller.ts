import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDb, saveDb } from '../database';
import type { AuthedRequest } from '../middleware/auth';
import { appendAudit } from '../services/audit.service';
import {
  isKeyLocked,
  loginFailures,
  MAX_ACCOUNT_FAILURES,
  MAX_IP_FAILURES,
  MAX_TWO_FACTOR_ATTEMPTS,
  OAUTH_EXCHANGE_COOKIE_BASE,
  OAUTH_STATE_COOKIE_BASE,
  recordLoginFailure,
  TWO_FACTOR_TTL_MS,
  twoFactorChallenges,
} from '../services/loginSecurity.service';
import { signToken } from '../services/session.service';
import {
  buildAuthorizeUrl,
  consumeExchangeCode,
  consumeOAuthState,
  createExchangeCode,
  exchangeAndVerifySocialCode,
  findOrCreateSocialPassenger,
  isAllowedRequestOrigin,
  isSocialProviderConfigured,
  parseCookies,
  renderOAuthCallbackHtml,
  revokeTokenJti,
  SOCIAL_FALLBACK_COOKIE_NAME,
  type SocialProvider,
  STATE_COOKIE_NAME,
} from '../services/socialAuth.service';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  formatManualKey,
  generateBase32Secret,
  verifyTotpCode,
} from '../services/totp.service';
import { hashPassword, sanitizeUser, verifyPassword } from '../utils/security';

// Staff sign-in with username or email + password (social passenger accounts cannot use password login)
export function login(req: Request, res: Response) {
  const { email, identifier, password } = req.body || {};
  const rawId = typeof identifier === 'string' && identifier.trim() ? identifier : email;
  if (typeof rawId !== 'string' || typeof password !== 'string' || !rawId.trim() || !password) {
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }
  const normalized = rawId.trim().toLowerCase();
  const clientIp = req.ip || 'unknown';
  const ipKey = `ip:${clientIp}`;
  const acctKey = `acct:${clientIp}:${normalized}`;

  if (isKeyLocked(ipKey) || isKeyLocked(acctKey)) {
    res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => {
    if (!u.passwordHash) return false;
    if (u.authProvider === 'google' || u.authProvider === 'apple') return false;
    return (
      u.email.toLowerCase() === normalized ||
      (typeof u.username === 'string' && u.username.toLowerCase() === normalized)
    );
  });
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash) || user.status === 'Suspended') {
    recordLoginFailure(acctKey, MAX_ACCOUNT_FAILURES);
    recordLoginFailure(ipKey, MAX_IP_FAILURES);
    if (isKeyLocked(acctKey) || isKeyLocked(ipKey)) {
      res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
      return;
    }
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }

  loginFailures.delete(acctKey);

  if (user.role === 'station_admin' || user.role === 'super_admin') {
    const challengeToken = crypto.randomBytes(24).toString('base64url');
    const existingSecret = decryptTotpSecret(user.totpSecret);
    const needsSetup = !user.totpEnabled || !existingSecret;
    const pendingSecret = needsSetup ? generateBase32Secret() : undefined;

    twoFactorChallenges.set(challengeToken, {
      userId: user.id,
      setupRequired: needsSetup,
      pendingSecret,
      expiresAt: Date.now() + TWO_FACTOR_TTL_MS,
      attempts: 0,
    });

    const issuer = db.settings.managingAgencyName || 'Adama City Transport Agency';
    if (needsSetup && pendingSecret) {
      res.json({
        requiresTwoFactor: true,
        challengeToken,
        setupRequired: true,
        otpauthUri: buildOtpAuthUri(user.username || user.email, issuer, pendingSecret),
        manualKey: formatManualKey(pendingSecret),
      });
      return;
    }
    res.json({
      requiresTwoFactor: true,
      challengeToken,
      setupRequired: false,
    });
    return;
  }

  const token = signToken(user);
  appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'USER_LOGIN', 'User', user.id, 'Authenticated via private staff sign-in.');
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
}

export function verifyTwoFactor(req: Request, res: Response) {
  const { challengeToken, code } = req.body || {};
  if (typeof challengeToken !== 'string' || typeof code !== 'string') {
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }
  const challenge = twoFactorChallenges.get(challengeToken);
  if (!challenge || challenge.expiresAt <= Date.now()) {
    if (challenge) twoFactorChallenges.delete(challengeToken);
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === challenge.userId && u.status === 'Active');
  if (!user || (user.role !== 'station_admin' && user.role !== 'super_admin')) {
    twoFactorChallenges.delete(challengeToken);
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }

  const activeSecret = challenge.setupRequired
    ? challenge.pendingSecret
    : decryptTotpSecret(user.totpSecret);
  if (!activeSecret || !verifyTotpCode(activeSecret, code, 1)) {
    challenge.attempts += 1;
    if (challenge.attempts >= MAX_TWO_FACTOR_ATTEMPTS) {
      twoFactorChallenges.delete(challengeToken);
      res.status(429).json({ error: 'Too many failed attempts. Please try again later.' });
      return;
    }
    res.status(401).json({ error: 'Incorrect details' });
    return;
  }

  if (challenge.setupRequired && challenge.pendingSecret) {
    user.totpSecret = encryptTotpSecret(challenge.pendingSecret);
    user.totpEnabled = true;
    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: user.role },
      'ADMIN_2FA_ENROLLED',
      'User',
      user.id,
      'Administrator enrolled two-step verification.'
    );
  }

  twoFactorChallenges.delete(challengeToken);
  const token = signToken(user);
  appendAudit(db, { id: user.id, name: user.fullName, role: user.role }, 'USER_LOGIN', 'User', user.id, 'Authenticated via private staff sign-in with two-step verification.');
  saveDb(db);
  res.json({ token, user: sanitizeUser(user) });
}

// Passenger accounts use Google or Apple social sign-in only; staff accounts are created by agency administrators.
export function register(_req: Request, res: Response) {
  res.status(403).json({
    error: 'Passenger accounts use Continue with Google or Continue with Apple. Staff accounts are created by Adama City Transport Agency administrators.',
  });
}

export function resetPassword(req: AuthedRequest, res: Response) {
  const { email, newPassword } = req.body || {};
  if (typeof email !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
    res.status(400).json({ error: 'Valid email and new password (min 6 characters) required.' });
    return;
  }
  const actor = req.currentUser;
  if (!actor) {
    res.status(401).json({
      error: 'Contact the Station Administrator to reset a staff password.',
    });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && Boolean(u.passwordHash));
  if (!user) {
    res.status(404).json({ error: 'Password-based account not found.' });
    return;
  }
  const isAdmin = actor.role === 'station_admin' || actor.role === 'super_admin';
  if (!isAdmin && actor.id !== user.id) {
    res.status(403).json({ error: 'Insufficient permissions to reset this password.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  appendAudit(db, { id: actor.id, name: actor.fullName, role: actor.role }, 'PASSWORD_RESET', 'User', user.id, 'Password updated.');
  saveDb(db);
  res.json({ message: 'Password updated successfully.' });
}

// Public capability check for social sign-in buttons (never exposes secrets)
export function listSocialProviders(_req: Request, res: Response) {
  res.json({
    googleConfigured: isSocialProviderConfigured('google'),
    appleConfigured: isSocialProviderConfigured('apple'),
  });
}

// 1. Start Google or Apple OAuth Authorization Code popup flow with browser-bound CSRF state cookie
export function getSocialSignInUrl(req: Request, res: Response) {
  const rawProvider = typeof req.query['provider'] === 'string' ? req.query['provider'] : '';
  if (rawProvider !== 'google' && rawProvider !== 'apple') {
    res.status(400).json({ error: 'Invalid sign-in provider.', code: 'INVALID_PROVIDER' });
    return;
  }
  const provider: SocialProvider = rawProvider;
  if (!isSocialProviderConfigured(provider)) {
    res.status(503).json({
      error:
        provider === 'google'
          ? 'Google sign-in is not configured on this server yet.'
          : 'Apple sign-in is not configured on this server yet.',
      code: 'PROVIDER_NOT_CONFIGURED',
    });
    return;
  }
  const { url, cookieNonce } = buildAuthorizeUrl(provider);
  res.cookie(STATE_COOKIE_NAME, cookieNonce, {
    ...OAUTH_STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });
  res.json({ url });
}

export async function handleSocialCallback(
  provider: SocialProvider,
  req: Request,
  res: Response,
  params: { code?: string; state?: string; error?: string; appleUserJson?: string }
) {
  const cookies = parseCookies(req.headers.cookie);
  const stateNonce = cookies[STATE_COOKIE_NAME];
  res.clearCookie(STATE_COOKIE_NAME, OAUTH_STATE_COOKIE_BASE);

  if (params.error) {
    const cancelled =
      params.error === 'access_denied' ||
      params.error === 'user_cancelled_authorize' ||
      params.error === 'cancelled';
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          code: cancelled ? 'CANCELLED' : 'PROVIDER_ERROR',
          error: cancelled ? 'Sign-in was cancelled.' : 'Sign-in could not be completed. Please try again.',
        })
      );
    return;
  }

  const stateResult = consumeOAuthState(provider, params.state, stateNonce);
  if (!params.code || !stateResult.valid || !stateResult.oidcNonceHash) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          code: 'INVALID_STATE',
          error: 'Sign-in session expired or could not be verified. Please try again.',
        })
      );
    return;
  }

  if (!isSocialProviderConfigured(provider)) {
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          code: 'PROVIDER_NOT_CONFIGURED',
          error:
            provider === 'google'
              ? 'Google sign-in is not configured on this server yet.'
              : 'Apple sign-in is not configured on this server yet.',
        })
      );
    return;
  }

  try {
    const verified = await exchangeAndVerifySocialCode({
      provider,
      code: params.code,
      oidcNonceHash: stateResult.oidcNonceHash,
      appleUserJson: params.appleUserJson,
    });

    const db = getDb();
    const { user, isNewAccount } = findOrCreateSocialPassenger(db, verified);
    if (user.status === 'Suspended') {
      res
        .status(403)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            code: 'ACCOUNT_SUSPENDED',
            error: 'This passenger account is suspended. Contact Adama City Transport Agency.',
          })
        );
      return;
    }

    appendAudit(
      db,
      { id: user.id, name: user.fullName, role: 'passenger' },
      isNewAccount ? 'PASSENGER_SOCIAL_REGISTER' : 'PASSENGER_SOCIAL_LOGIN',
      'User',
      user.id,
      `Passenger authenticated via ${provider === 'google' ? 'Google' : 'Apple'}.`
    );
    saveDb(db);

    const exchangeCode = createExchangeCode(user.id, provider, isNewAccount);
    // Fallback cookie in case a strict COOP header severs window.opener
    res.cookie(SOCIAL_FALLBACK_COOKIE_NAME, exchangeCode, {
      ...OAUTH_EXCHANGE_COOKIE_BASE,
      maxAge: 60 * 1000,
    });
    res
      .type('html')
      .send(renderOAuthCallbackHtml({ type: 'OAUTH_AUTH_SUCCESS', exchangeCode, provider }));
  } catch (err) {
    console.error(`[SocialAuth:${provider}] callback error:`, err instanceof Error ? err.message : err);
    // Avoid 502/503/504 on callback routes (intercepted by upstream proxy warmup page)
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          code: 'VERIFICATION_FAILED',
          error: 'Could not verify your account. Please try again.',
        })
      );
  }
}

// 2a. Google OAuth callback (GET, both with and without trailing slash)
export async function googleCallback(req: Request, res: Response) {
  await handleSocialCallback('google', req, res, {
    code: typeof req.query['code'] === 'string' ? req.query['code'] : undefined,
    state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
    error: typeof req.query['error'] === 'string' ? req.query['error'] : undefined,
  });
}

// 2b. Apple OAuth callback (form_post POST + GET fallback, both with and without trailing slash)
export async function appleCallbackPost(req: Request, res: Response) {
  await handleSocialCallback('apple', req, res, {
    code: typeof req.body?.code === 'string' ? req.body.code : undefined,
    state: typeof req.body?.state === 'string' ? req.body.state : undefined,
    error: typeof req.body?.error === 'string' ? req.body.error : undefined,
    appleUserJson: typeof req.body?.user === 'string' ? req.body.user : undefined,
  });
}

export async function appleCallbackGet(req: Request, res: Response) {
  await handleSocialCallback('apple', req, res, {
    code: typeof req.query['code'] === 'string' ? req.query['code'] : undefined,
    state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
    error: typeof req.query['error'] === 'string' ? req.query['error'] : undefined,
  });
}

// 3. Exchange single-use server code for signed in-memory session token (no tokens in postMessage)
export function exchangeSocialCode(req: Request, res: Response) {
  const bodyCode = typeof req.body?.exchangeCode === 'string' ? req.body.exchangeCode : undefined;
  const cookies = parseCookies(req.headers.cookie);
  const cookieCode = cookies[SOCIAL_FALLBACK_COOKIE_NAME];

  if (!bodyCode && cookieCode && !isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin.' });
    return;
  }

  const codeToUse = bodyCode || cookieCode;
  res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
  const entry = consumeExchangeCode(codeToUse);
  if (!entry) {
    res.status(400).json({ error: 'Sign-in session expired. Please try again.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === entry.userId && u.role === 'passenger');
  if (!user || user.status !== 'Active') {
    res.status(403).json({ error: 'Unable to start passenger session.' });
    return;
  }

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user), isNewAccount: entry.isNewAccount });
}

// Server-side sign-out: revoke current token until automatic expiry and clear any fallback cookie
export function logout(req: AuthedRequest, res: Response) {
  if (req.sessionPayload?.jti) {
    revokeTokenJti(req.sessionPayload.jti, req.sessionPayload.exp);
  }
  res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
  if (req.currentUser) {
    const db = getDb();
    appendAudit(db, { id: req.currentUser.id, name: req.currentUser.fullName, role: req.currentUser.role }, 'USER_LOGOUT', 'User', req.currentUser.id, 'Signed out and revoked session token.');
    saveDb(db);
  }
  res.json({ ok: true });
}

// Passenger self-service account deletion (never permitted for staff accounts)
export function deleteAccount(req: AuthedRequest, res: Response) {
  const actor = req.currentUser!;
  if (actor.role !== 'passenger') {
    res.status(403).json({
      error: 'Staff accounts cannot be self-deleted. Contact the Station Administrator.',
    });
    return;
  }
  const db = getDb();
  const idx = db.users.findIndex((u) => u.id === actor.id && u.role === 'passenger');
  if (idx < 0) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  db.users.splice(idx, 1);
  db.notifications = db.notifications.filter((n) => n.userId !== actor.id);
  if (req.sessionPayload?.jti) {
    revokeTokenJti(req.sessionPayload.jti, req.sessionPayload.exp);
  }
  appendAudit(
    db,
    { id: actor.id, name: 'Deleted Passenger', role: 'passenger' },
    'PASSENGER_ACCOUNT_DELETED',
    'User',
    actor.id,
    'Passenger permanently deleted their own account.'
  );
  saveDb(db);
  res.clearCookie(SOCIAL_FALLBACK_COOKIE_NAME, OAUTH_EXCHANGE_COOKIE_BASE);
  res.json({ ok: true });
}

export function getCurrentUser(req: AuthedRequest, res: Response) {
  res.json({ user: sanitizeUser(req.currentUser!) });
}

export function updatePreferences(req: AuthedRequest, res: Response) {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.currentUser!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  // Language choice is strictly per visitor/browser and is never saved on the server.
  const { notificationPrefs } = req.body || {};
  if (notificationPrefs && typeof notificationPrefs === 'object') {
    user.notificationPrefs = {
      departureReminders: Boolean(notificationPrefs.departureReminders),
      gateChanges: Boolean(notificationPrefs.gateChanges),
      boardingAlerts: Boolean(notificationPrefs.boardingAlerts),
      announcements: Boolean(notificationPrefs.announcements),
    };
  }
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
}
