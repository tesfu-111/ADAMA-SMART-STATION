export const OAUTH_STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

export const OAUTH_EXCHANGE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

// Login failure lockout & admin two-step verification (TOTP) challenge stores
export const LOGIN_WINDOW_MS = 15 * 60_000;

export const LOGIN_LOCKOUT_MS = 15 * 60_000;

export const MAX_ACCOUNT_FAILURES = 5;

export const MAX_IP_FAILURES = 20;

export const TWO_FACTOR_TTL_MS = 5 * 60_000;

export const MAX_TWO_FACTOR_ATTEMPTS = 5;

export type FailureBucket = { count: number; windowStart: number; lockedUntil: number };

export const loginFailures = new Map<string, FailureBucket>();

export const twoFactorChallenges = new Map<
  string,
  {
    userId: string;
    setupRequired: boolean;
    pendingSecret?: string;
    expiresAt: number;
    attempts: number;
  }
>();

export function getFailureBucket(key: string): FailureBucket {
  const now = Date.now();
  const existing = loginFailures.get(key);
  if (!existing || (existing.lockedUntil <= now && now - existing.windowStart > LOGIN_WINDOW_MS)) {
    const fresh: FailureBucket = { count: 0, windowStart: now, lockedUntil: 0 };
    loginFailures.set(key, fresh);
    return fresh;
  }
  return existing;
}

export function isKeyLocked(key: string): boolean {
  const bucket = loginFailures.get(key);
  if (!bucket) return false;
  return bucket.lockedUntil > Date.now();
}

export function recordLoginFailure(key: string, maxAttempts: number): void {
  const bucket = getFailureBucket(key);
  bucket.count += 1;
  if (bucket.count >= maxAttempts) {
    bucket.lockedUntil = Date.now() + LOGIN_LOCKOUT_MS;
  }
}
