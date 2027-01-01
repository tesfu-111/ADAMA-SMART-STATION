import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export const PORT = Number(process.env.PORT || 5000);
export const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
export const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
export const TICKET_SIGNING_SECRET = process.env.TICKET_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

/** PostgreSQL connection string. When empty, data is kept in data/station_store.json instead. */
export const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
/** Set DATABASE_SSL=true for hosted databases that require an encrypted connection. */
export const DATABASE_SSL = process.env.DATABASE_SSL === 'true';
