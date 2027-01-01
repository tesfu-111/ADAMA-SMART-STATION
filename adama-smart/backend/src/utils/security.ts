import crypto from 'crypto';
import type { StoredScannerDevice, StoredUser } from '../types/database';
import type { ScannerDevice, UserAccount } from '../types/models';

export function createVehicleQrToken(): string {
  return `VQR-${crypto.randomBytes(18).toString('base64url')}`;
}

export function hashQrToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function createScannerApiKey(): { rawKey: string; keyHash: string; keyPreview: string } {
  const rawKey = `adm_scn_${crypto.randomBytes(20).toString('base64url')}`;
  return {
    rawKey,
    keyHash: hashPassword(rawKey),
    keyPreview: `adm_scn_••••${rawKey.slice(-4)}`,
  };
}

export function sanitizeScannerDevice(device: StoredScannerDevice): ScannerDevice {
  const { apiKeyHash: _ignored, ...safe } = device;
  return safe;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _ignoredHash, providerSubject: _ignoredSub, totpSecret, ...safe } = user;
  return {
    ...safe,
    totpEnabled: Boolean(totpSecret && user.totpEnabled),
  };
}
