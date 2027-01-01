import crypto from 'crypto';
import { SESSION_SECRET } from '../config/env';
import { isTokenJtiRevoked } from './socialAuth.service';
import type { StoredUser } from '../types/database';
import type { UserRole } from '../types/models';

export interface SessionPayload {
  uid: string;
  role: UserRole;
  jti?: string;
  exp: number;
}

export function signToken(user: StoredUser): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    jti: crypto.randomUUID(),
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h automatic expiry
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (Date.now() > parsed.exp) return null;
    if (isTokenJtiRevoked(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}
