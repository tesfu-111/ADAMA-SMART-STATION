import crypto from 'node:crypto';
import type { StationDatabase, StoredUser } from '../types/database';

export type SocialProvider = 'google' | 'apple';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const MAX_PENDING_STATES = 1000;

const EXCHANGE_CODE_TTL_MS = 60 * 1000; // 60 seconds

const MAX_EXCHANGE_CODES = 1000;

const MAX_REVOKED_JTIS = 5000;

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export const STATE_COOKIE_NAME = 'oauth_state_nonce';

export const SOCIAL_FALLBACK_COOKIE_NAME = 'oauth_social_exchange';

interface PendingStateEntry {
  provider: SocialProvider;
  nonceHash: string;
  oidcNonceHash: string;
  expiresAt: number;
}

interface ExchangeEntry {
  userId: string;
  provider: SocialProvider;
  isNewAccount: boolean;
  expiresAt: number;
}

interface JwkKey {
  kty: string;
  kid?: string;
  use?: string;
  alg?: string;
  n?: string;
  e?: string;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __adamaOAuthStates?: Map<string, PendingStateEntry>;
  __adamaOAuthExchanges?: Map<string, ExchangeEntry>;
  __adamaRevokedJtis?: Map<string, number>;
  __adamaJwksCache?: Map<string, JwksCacheEntry>;
};

const pendingStates = (globalStore.__adamaOAuthStates ??= new Map());

const exchangeCodes = (globalStore.__adamaOAuthExchanges ??= new Map());

const revokedJtis = (globalStore.__adamaRevokedJtis ??= new Map());

const jwksCache = (globalStore.__adamaJwksCache ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  return originHeader === getExpectedOrigin();
}

export function getSocialRedirectUri(provider: SocialProvider): string {
  return `${getAppUrl()}/auth/callback/${provider}`;
}

export function isSocialProviderConfigured(provider: SocialProvider): boolean {
  if (provider === 'google') {
    return Boolean(
      process.env['GOOGLE_OAUTH_CLIENT_ID']?.trim() &&
        process.env['GOOGLE_OAUTH_CLIENT_SECRET']?.trim()
    );
  }
  return Boolean(
    process.env['APPLE_CLIENT_ID']?.trim() &&
      process.env['APPLE_TEAM_ID']?.trim() &&
      process.env['APPLE_KEY_ID']?.trim() &&
      process.env['APPLE_PRIVATE_KEY']?.trim()
  );
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
}

export function createOAuthState(provider: SocialProvider): {
  state: string;
  cookieNonce: string;
  oidcNonce: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const cookieNonce = crypto.randomBytes(32).toString('hex');
  const oidcNonce = crypto.randomBytes(24).toString('hex');
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(cookieNonce),
    oidcNonceHash: sha256Hex(oidcNonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, cookieNonce, oidcNonce };
}

export function consumeOAuthState(
  provider: SocialProvider,
  incomingState: string | undefined,
  cookieNonce: string | undefined
): { valid: boolean; oidcNonceHash?: string } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false };
  if (entry.provider !== provider) return { valid: false };
  if (!safeEqualHex(entry.nonceHash, sha256Hex(cookieNonce))) return { valid: false };
  return { valid: true, oidcNonceHash: entry.oidcNonceHash };
}

export function createExchangeCode(
  userId: string,
  provider: SocialProvider,
  isNewAccount: boolean
): string {
  const now = Date.now();
  for (const [key, entry] of exchangeCodes.entries()) {
    if (entry.expiresAt <= now) exchangeCodes.delete(key);
  }
  while (exchangeCodes.size >= MAX_EXCHANGE_CODES) {
    const oldest = exchangeCodes.keys().next().value;
    if (!oldest) break;
    exchangeCodes.delete(oldest);
  }
  const code = crypto.randomBytes(32).toString('hex');
  exchangeCodes.set(code, {
    userId,
    provider,
    isNewAccount,
    expiresAt: now + EXCHANGE_CODE_TTL_MS,
  });
  return code;
}

export function consumeExchangeCode(code: string | undefined): ExchangeEntry | null {
  if (!code || typeof code !== 'string') return null;
  const entry = exchangeCodes.get(code);
  if (!entry) return null;
  exchangeCodes.delete(code); // Single-use
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
}

export function revokeTokenJti(jti: string | undefined, expiresAtMs: number): void {
  if (!jti) return;
  const now = Date.now();
  for (const [key, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(key);
  }
  while (revokedJtis.size >= MAX_REVOKED_JTIS) {
    const oldest = revokedJtis.keys().next().value;
    if (!oldest) break;
    revokedJtis.delete(oldest);
  }
  revokedJtis.set(jti, Math.max(now + 1000, expiresAtMs));
}

export function isTokenJtiRevoked(jti: string | undefined): boolean {
  if (!jti) return false;
  const exp = revokedJtis.get(jti);
  if (exp === undefined) return false;
  if (exp <= Date.now()) {
    revokedJtis.delete(jti);
    return false;
  }
  return true;
}

export function buildAuthorizeUrl(provider: SocialProvider): {
  url: string;
  cookieNonce: string;
} {
  const { state, cookieNonce, oidcNonce } = createOAuthState(provider);
  const redirectUri = getSocialRedirectUri(provider);

  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: process.env['GOOGLE_OAUTH_CLIENT_ID']!.trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce: oidcNonce,
      prompt: 'select_account',
      access_type: 'online',
    });
    return {
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      cookieNonce,
    };
  }

  const params = new URLSearchParams({
    client_id: process.env['APPLE_CLIENT_ID']!.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
    nonce: oidcNonce,
  });
  return {
    url: `https://appleid.apple.com/auth/authorize?${params.toString()}`,
    cookieNonce,
  };
}

function createAppleClientSecret(): string {
  const teamId = process.env['APPLE_TEAM_ID']!.trim();
  const keyId = process.env['APPLE_KEY_ID']!.trim();
  const clientId = process.env['APPLE_CLIENT_ID']!.trim();
  const privateKeyRaw = process.env['APPLE_PRIVATE_KEY']!.trim().replace(/\\n/g, '\n');

  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: teamId,
      iat: nowSec,
      exp: nowSec + 300, // 5 minutes
      aud: 'https://appleid.apple.com',
      sub: clientId,
    })
  ).toString('base64url');

  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .sign('sha256', Buffer.from(signingInput, 'utf8'), {
      key: privateKeyRaw,
      dsaEncoding: 'ieee-p1363',
    })
    .toString('base64url');

  return `${signingInput}.${signature}`;
}

async function fetchJwksKeys(jwksUrl: string, forceRefresh = false): Promise<JwkKey[]> {
  const cached = jwksCache.get(jwksUrl);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.keys;
  }
  const resp = await fetch(jwksUrl, { headers: { Accept: 'application/json' } });
  if (!resp.ok) {
    throw new Error(`Unable to load verification keys (${resp.status}).`);
  }
  const data = (await resp.json()) as { keys?: JwkKey[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('Provider verification keys response was empty.');
  }
  jwksCache.set(jwksUrl, {
    keys: data.keys,
    expiresAt: Date.now() + JWKS_CACHE_TTL_MS,
  });
  return data.keys;
}

interface VerifiedIdentityClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  nonce?: string;
  iss: string;
  aud: string | string[];
  exp: number;
}

async function verifyRs256IdToken(params: {
  idToken: string;
  jwksUrl: string;
  expectedIssuers: string[];
  expectedAudience: string;
  expectedOidcNonceHash: string;
}): Promise<VerifiedIdentityClaims> {
  const parts = params.idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed identity token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported identity token signing algorithm.');
  }

  let keys = await fetchJwksKeys(params.jwksUrl, false);
  let matchedJwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!matchedJwk) {
    // Key rotation: retry once with fresh JWKS
    keys = await fetchJwksKeys(params.jwksUrl, true);
    matchedJwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }
  if (!matchedJwk) {
    throw new Error('Matching provider signing key not found.');
  }

  const publicKey = crypto.createPublicKey({
    key: matchedJwk as crypto.JsonWebKey,
    format: 'jwk',
  });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(sigB64, 'base64url');
  const validSig = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!validSig) {
    throw new Error('Identity token signature verification failed.');
  }

  const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
    nonce?: unknown;
    iss?: unknown;
    aud?: unknown;
    exp?: unknown;
  };

  if (typeof claims.iss !== 'string' || !params.expectedIssuers.includes(claims.iss)) {
    throw new Error('Invalid token issuer.');
  }
  const audMatch = Array.isArray(claims.aud)
    ? claims.aud.includes(params.expectedAudience)
    : claims.aud === params.expectedAudience;
  if (!audMatch) {
    throw new Error('Invalid token audience.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec - 60) {
    throw new Error('Identity token has expired.');
  }
  if (typeof claims.nonce !== 'string') {
    throw new Error('Missing token nonce.');
  }
  // Support raw nonce claim (Google / standard OIDC) or sha256-hashed nonce claim
  const nonceMatches =
    safeEqualHex(sha256Hex(claims.nonce), params.expectedOidcNonceHash) ||
    safeEqualHex(claims.nonce, params.expectedOidcNonceHash);
  if (!nonceMatches) {
    throw new Error('Invalid token nonce.');
  }
  if (typeof claims.sub !== 'string' || !claims.sub.trim()) {
    throw new Error('Missing account identifier.');
  }
  if (typeof claims.email !== 'string' || !claims.email.includes('@')) {
    throw new Error('Verified email address was not provided.');
  }

  const emailVerified =
    claims.email_verified === true || claims.email_verified === 'true';

  return {
    sub: claims.sub.trim(),
    email: claims.email.trim().toLowerCase(),
    emailVerified,
    name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : undefined,
    nonce: claims.nonce,
    iss: claims.iss,
    aud: claims.aud as string | string[],
    exp: claims.exp,
  };
}

export interface VerifiedSocialProfile {
  provider: SocialProvider;
  subject: string;
  email: string;
  fullName: string;
}

export async function exchangeAndVerifySocialCode(params: {
  provider: SocialProvider;
  code: string;
  oidcNonceHash: string;
  appleUserJson?: string;
}): Promise<VerifiedSocialProfile> {
  const { provider, code, oidcNonceHash, appleUserJson } = params;
  const redirectUri = getSocialRedirectUri(provider);

  if (provider === 'google') {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GOOGLE_OAUTH_CLIENT_ID']!.trim(),
        client_secret: process.env['GOOGLE_OAUTH_CLIENT_SECRET']!.trim(),
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenData = (await tokenResp.json()) as { id_token?: string; error?: string };
    if (!tokenResp.ok || !tokenData.id_token) {
      throw new Error(tokenData.error || 'Google token exchange failed.');
    }

    const claims = await verifyRs256IdToken({
      idToken: tokenData.id_token,
      jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
      expectedIssuers: ['https://accounts.google.com', 'accounts.google.com'],
      expectedAudience: process.env['GOOGLE_OAUTH_CLIENT_ID']!.trim(),
      expectedOidcNonceHash: oidcNonceHash,
    });
    if (!claims.emailVerified) {
      throw new Error('Please verify your Google email address before signing in.');
    }

    const fallbackName = claims.email.split('@')[0] || 'Passenger';
    return {
      provider: 'google',
      subject: claims.sub,
      email: claims.email,
      fullName: (claims.name || fallbackName).slice(0, 80),
    };
  }

  // Apple Authorization Code exchange + ES256 client secret + RS256 ID token check
  const clientSecret = createAppleClientSecret();
  const tokenResp = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: process.env['APPLE_CLIENT_ID']!.trim(),
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const tokenData = (await tokenResp.json()) as { id_token?: string; error?: string };
  if (!tokenResp.ok || !tokenData.id_token) {
    throw new Error(tokenData.error || 'Apple token exchange failed.');
  }

  const claims = await verifyRs256IdToken({
    idToken: tokenData.id_token,
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    expectedIssuers: ['https://appleid.apple.com'],
    expectedAudience: process.env['APPLE_CLIENT_ID']!.trim(),
    expectedOidcNonceHash: oidcNonceHash,
  });

  // Apple sends the user's name only on the very first sign-in via form_post `user` field
  let appleName = '';
  if (appleUserJson) {
    try {
      const parsed = JSON.parse(appleUserJson) as {
        name?: { firstName?: unknown; lastName?: unknown };
      };
      const first = typeof parsed.name?.firstName === 'string' ? parsed.name.firstName.trim() : '';
      const last = typeof parsed.name?.lastName === 'string' ? parsed.name.lastName.trim() : '';
      appleName = [first, last].filter(Boolean).join(' ').trim();
    } catch {
      appleName = '';
    }
  }
  const fallbackName = claims.email.split('@')[0] || 'Passenger';
  return {
    provider: 'apple',
    subject: claims.sub,
    email: claims.email,
    fullName: (appleName || claims.name || fallbackName).slice(0, 80),
  };
}

/**
 * Resolves a verified Google/Apple identity strictly to a `passenger` account.
 * NEVER links to or returns any staff account, even if the email matches a staff member.
 * Stores ONLY name, email, and sign-in provider (no password, no extra details).
 */
export function findOrCreateSocialPassenger(
  db: StationDatabase,
  profile: VerifiedSocialProfile
): { user: StoredUser; isNewAccount: boolean } {
  const emailNorm = profile.email.trim().toLowerCase();

  // First match by exact provider + subject among passenger-only accounts
  let existing = db.users.find(
    (u) =>
      u.role === 'passenger' &&
      u.authProvider === profile.provider &&
      u.providerSubject === profile.subject
  );

  // If no subject match, match an existing passenger account using the same email + provider
  if (!existing) {
    existing = db.users.find(
      (u) =>
        u.role === 'passenger' &&
        u.authProvider === profile.provider &&
        u.email.toLowerCase() === emailNorm
    );
  }

  if (existing) {
    // Keep role strictly passenger
    existing.role = 'passenger';
    existing.authProvider = profile.provider;
    existing.providerSubject = profile.subject;
    existing.email = emailNorm;
    if (profile.fullName && profile.fullName !== emailNorm.split('@')[0]) {
      existing.fullName = profile.fullName;
    }
    // Ensure no password hash is stored on social accounts
    delete existing.passwordHash;
    return { user: existing, isNewAccount: false };
  }

  // Create a fresh passenger-only account (even if a staff account has this same email!)
  const newUser: StoredUser = {
    id: `usr-pax-${crypto.randomUUID().slice(0, 8)}`,
    email: emailNorm,
    fullName: profile.fullName.trim() || emailNorm.split('@')[0] || 'Passenger',
    phone: '',
    role: 'passenger',
    authProvider: profile.provider,
    providerSubject: profile.subject,
    status: 'Active',
    preferredLanguage: 'en',
    notificationPrefs: {
      departureReminders: true,
      gateChanges: true,
      boardingAlerts: true,
      announcements: true,
    },
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);
  return { user: newUser, isNewAccount: true };
}

export function renderOAuthCallbackHtml(
  payload:
    | { type: 'OAUTH_AUTH_SUCCESS'; exchangeCode: string; provider: SocialProvider }
    | { type: 'OAUTH_AUTH_ERROR'; error: string; code?: string }
): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText =
    payload.type === 'OAUTH_AUTH_SUCCESS'
      ? 'Sign-in complete. This window will close automatically.'
      : payload.error || 'Sign-in was not completed. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>ADAMA Smart Station Sign-In</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #0F2342; color: #FFFFFF; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      .card { max-width: 360px; padding: 28px; border-radius: 20px; background: rgba(255,255,255,0.08); border: 1px solid rgba(34,211,238,0.35); }
      p { margin: 0; font-size: 14px; line-height: 1.5; color: #E2E8F0; }
    </style>
  </head>
  <body>
    <div class="card">
      <p>${statusText.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] || c))}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, window.location.origin);
            window.close();
            return;
          }
        } catch (_err) {}
        setTimeout(function () { window.location.href = '/'; }, 1200);
      })();
    </script>
  </body>
</html>`;
}
