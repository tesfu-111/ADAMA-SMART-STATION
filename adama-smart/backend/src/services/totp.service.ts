import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const TOTP_STEP_SECONDS = 30;

const TOTP_DIGITS = 6;

const ENC_PREFIX = 'enc:v1:';

function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i]!;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]!);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateBase32Secret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

export function formatManualKey(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

export function buildOtpAuthUri(accountName: string, issuer: string, secret: string): string {
  const cleanIssuer = issuer.trim() || 'Adama City Transport Agency';
  const cleanAccount = accountName.trim() || 'staff';
  const label = encodeURIComponent(`${cleanIssuer}:${cleanAccount}`);
  const params = new URLSearchParams({
    secret,
    issuer: cleanIssuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateTotpCode(secret: string, timestampMs = Date.now(), stepOffset = 0): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  const mod = 10 ** TOTP_DIGITS;
  return String(binary % mod).padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(secret: string, submittedCode: string, windowSteps = 1): boolean {
  const digits = submittedCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(digits)) return false;
  const submittedBuf = Buffer.from(digits, 'utf8');
  const nowMs = Date.now();
  let matched = false;
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const candidate = generateTotpCode(secret, nowMs, offset);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (candidateBuf.length === submittedBuf.length && crypto.timingSafeEqual(candidateBuf, submittedBuf)) {
      matched = true;
    }
  }
  return matched;
}

function getOptionalEncryptionKey(): Buffer | null {
  const configured = process.env.SESSION_SECRET?.trim();
  if (!configured) return null;
  return crypto.createHash('sha256').update(`totp:${configured}`).digest();
}

export function encryptTotpSecret(secret: string): string {
  const key = getOptionalEncryptionKey();
  if (!key) {
    // Store in server-only DB field when SESSION_SECRET is unset so local enrollments survive restarts
    return secret;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptTotpSecret(stored: string | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(ENC_PREFIX)) return stored;
  const key = getOptionalEncryptionKey();
  if (!key) return null;
  const parts = stored.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0]!, 'base64');
    const tag = Buffer.from(parts[1]!, 'base64');
    const data = Buffer.from(parts[2]!, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
