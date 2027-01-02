import fs from 'fs';
import { DATA_DIR, DB_FILE } from '../config/paths';
import type { StationDatabase } from '../types/database';
import { createPool, isPostgresEnabled } from './connection';
import { upgradeStoredData } from './hydrate';
import { runMigrations } from './migrate';
import { PostgresStore } from './postgresStore';
import { createInitialSeedData } from './seed';

let cachedDb: StationDatabase | null = null;
let store: PostgresStore | null = null;
let postgresActive = false;
let onDbChangeListener: ((db: StationDatabase) => void) | null = null;

/** Connects to PostgreSQL, creates the tables, and loads the station data. Call once before listening. */
export async function initDatabase(): Promise<void> {
  if (!isPostgresEnabled()) {
    console.warn('DATABASE_URL is not set: saving data to data/station_store.json instead of PostgreSQL.');
    getDb();
    return;
  }
  try {
    const pool = createPool();
    await runMigrations(pool);
    const postgres = new PostgresStore(pool);
    let data = await postgres.load();
    let needsSave = false;
    if (data) {
      needsSave = upgradeStoredData(data);
    } else {
      // First start with an empty database: copy the existing JSON data, or the built-in demo data.
      const fromFile = fs.existsSync(DB_FILE);
      data = fromFile ? (JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as StationDatabase) : createInitialSeedData();
      if (fromFile) upgradeStoredData(data);
      needsSave = true;
      console.log(`PostgreSQL is empty: importing ${fromFile ? 'data/station_store.json' : 'the built-in demo data'}.`);
    }
    store = postgres;
    postgresActive = true;
    cachedDb = data;
    if (needsSave) {
      saveDb(data);
      await store.flush();
    }
    console.log('Connected to PostgreSQL.');
  } catch (error) {
    console.warn(
      'PostgreSQL unreachable — falling back to data/station_store.json:',
      error instanceof Error ? error.message : String(error)
    );
    store = null;
    postgresActive = false;
    getDb();
  }
}

/** The live station data. Change it, then call saveDb(db). */
export function getDb(): StationDatabase {
  if (cachedDb) return cachedDb;
  if (isPostgresEnabled() && postgresActive) throw new Error('initDatabase() must finish before getDb() is used.');
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as StationDatabase;
      const needsSave = upgradeStoredData(parsed);
      cachedDb = parsed;
      if (needsSave) saveDb(cachedDb);
      return cachedDb;
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  cachedDb = createInitialSeedData();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: StationDatabase): void {
  cachedDb = db;
  if (store) store.save(db);
  else saveToFile(db);
  if (onDbChangeListener) {
    try {
      onDbChangeListener(db);
    } catch {
      // ignore broadcast errors during persistence
    }
  }
}

function saveToFile(db: StationDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function setOnDbChangeListener(listener: (db: StationDatabase) => void): void {
  onDbChangeListener = listener;
}

export function hasPendingWrites(): boolean {
  return store?.hasPendingWrites() ?? false;
}

/** Waits until every saveDb() call so far is committed to PostgreSQL. */
export function flushDatabase(): Promise<void> {
  return store?.flush() ?? Promise.resolve();
}

export async function closeDatabase(): Promise<void> {
  await store?.close();
}
