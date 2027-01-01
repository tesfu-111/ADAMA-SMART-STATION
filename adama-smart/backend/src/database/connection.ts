import pg from 'pg';
import { DATABASE_SSL, DATABASE_URL } from '../config/env';

// PostgreSQL sends these types as text. Convert them back to the exact values the app uses.
const parsers: Record<number, (value: string) => unknown> = {
  20: Number, // BIGINT
  1700: Number, // NUMERIC
  1082: (value) => value, // DATE -> 'YYYY-MM-DD'
  1184: (value) => new Date(value.replace(' ', 'T').replace(/\+00$/, 'Z')).toISOString(), // TIMESTAMPTZ
};

export function isPostgresEnabled(): boolean {
  return DATABASE_URL !== '';
}

export function createPool(): pg.Pool {
  const pool = new pg.Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_SSL ? true : undefined,
    max: 5,
    connectionTimeoutMillis: 10_000,
    options: '-c timezone=UTC -c datestyle=ISO',
    types: {
      getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
        parsers[oid] ?? pg.types.getTypeParser(oid, format as 'text')) as typeof pg.types.getTypeParser,
    },
  });
  // Without this listener, a dropped idle connection would stop the whole server.
  pool.on('error', (error) => console.error('PostgreSQL connection lost:', error.message));
  return pool;
}
