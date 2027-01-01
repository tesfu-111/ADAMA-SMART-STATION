import type pg from 'pg';
import type { StationDatabase } from '../types/database';
import { fromRow, toRow } from './rowMapper';
import { COUNTERS, SETTINGS_TABLE, TABLES, type TableDef } from './tables';

type JsonRecord = Record<string, unknown>;
interface SavedRow {
  json: string;
  order: number;
}
interface RowChange {
  table: TableDef;
  id: string;
  /** null means the row was deleted */
  row: SavedRow | null;
}
interface CounterChange {
  counter: string;
  value: number;
}
type Change = RowChange | CounterChange;

const SETTINGS_ID = 'station';
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 5_000;
const quote = (name: string) => `"${name}"`;

function upsertSql(table: TableDef): string {
  const data = [...table.columns.filter((c) => c.name !== table.key).map((c) => c.name), 'extra', 'sort_order'];
  const all = [table.key, ...data];
  return `INSERT INTO ${quote(table.name)} (${all.map(quote).join(', ')})
    VALUES (${all.map((_, i) => `$${i + 1}`).join(', ')})
    ON CONFLICT (${quote(table.key)}) DO UPDATE SET ${data.map((c) => `${quote(c)} = EXCLUDED.${quote(c)}`).join(', ')}`;
}

/**
 * Keeps PostgreSQL in step with the in-memory station data.
 * Each save compares records with what was last written and stores only the differences,
 * in one transaction, in the same order the saves happened.
 */
export class PostgresStore {
  private saved = new Map<string, Map<string, SavedRow>>();
  private queue: Promise<void> = Promise.resolve();
  private waiting = 0;
  /** Changes from a failed write. They are written first next time, so nothing is skipped. */
  private failed: Change[] = [];
  private retryTimer: NodeJS.Timeout | undefined;

  constructor(private pool: pg.Pool) {
    for (const table of [...TABLES, SETTINGS_TABLE]) this.saved.set(table.name, new Map());
    this.saved.set('counters', new Map());
  }

  /** Reads all tables. Returns null when the database has no station data yet. */
  async load(): Promise<StationDatabase | null> {
    const settings = await this.pool.query(`SELECT * FROM ${quote(SETTINGS_TABLE.name)}`);
    if (settings.rows.length === 0) return null;

    const db: JsonRecord = { settings: fromRow(SETTINGS_TABLE, settings.rows[0]) };
    this.remember(SETTINGS_TABLE, SETTINGS_ID, db.settings, 0);

    for (const table of TABLES) {
      const { rows } = await this.pool.query(`SELECT * FROM ${quote(table.name)} ORDER BY sort_order, ${quote(table.key)}`);
      const records = rows.map((row) => {
        const record = fromRow<JsonRecord>(table, row);
        this.remember(table, String(row[table.key]), record, row.sort_order);
        return record;
      });
      db[table.collection] = table.isMap
        ? Object.fromEntries(records.map((r) => [r[table.keyField], r]))
        : records;
    }

    const counters = await this.pool.query('SELECT name, value FROM counters');
    for (const { name, value } of counters.rows) {
      db[name] = value;
      this.saved.get('counters')!.set(name, { json: String(value), order: 0 });
    }
    return db as unknown as StationDatabase;
  }

  /** Queues the differences for writing. Call flush() to wait until they are committed. */
  save(db: StationDatabase): void {
    const changes: Change[] = [];
    const data = db as unknown as JsonRecord;
    this.compare(SETTINGS_TABLE, [[SETTINGS_ID, db.settings]], changes);
    for (const table of TABLES) {
      const records = Object.values((data[table.collection] || {}) as JsonRecord) as JsonRecord[];
      this.compare(table, records.map((r) => [String(r[table.keyField]), r]), changes);
    }
    const savedCounters = this.saved.get('counters')!;
    for (const counter of COUNTERS) {
      const value = data[counter];
      if (typeof value !== 'number' || savedCounters.get(counter)?.json === String(value)) continue;
      savedCounters.set(counter, { json: String(value), order: 0 });
      changes.push({ counter, value });
    }
    if (changes.length > 0) this.enqueue(changes);
  }

  hasPendingWrites(): boolean {
    return this.waiting > 0;
  }

  /** Resolves when everything saved so far is committed; rejects if the latest write failed. */
  flush(): Promise<void> {
    return this.queue;
  }

  async close(): Promise<void> {
    clearTimeout(this.retryTimer);
    await this.queue.catch(() => undefined);
    await this.pool.end();
  }

  private enqueue(changes: Change[]): void {
    this.waiting += 1;
    const write = this.queue
      .catch(() => undefined)
      .then(async () => {
        const all = [...this.failed, ...changes];
        try {
          await this.writeWithRetry(all);
          this.failed = [];
        } catch (error) {
          this.failed = all;
          console.error('Could not save to PostgreSQL, will retry:', (error as Error).message);
          clearTimeout(this.retryTimer);
          this.retryTimer = setTimeout(() => this.enqueue([]), RETRY_DELAY_MS);
          throw error;
        } finally {
          this.waiting -= 1;
        }
      });
    this.queue = write;
    write.catch(() => undefined); // reported above; flush() passes the error to the request
  }

  private remember(table: TableDef, id: string, record: unknown, order: number): void {
    this.saved.get(table.name)!.set(id, { json: JSON.stringify(record), order });
  }

  private compare(table: TableDef, records: [string, unknown][], changes: Change[]): void {
    const saved = this.saved.get(table.name)!;
    const orders = this.assignOrder(records.map(([id]) => saved.get(id)?.order ?? Number.NaN));
    const current = new Set<string>();
    records.forEach(([id, record], index) => {
      current.add(id);
      const json = JSON.stringify(record);
      const before = saved.get(id);
      if (before && before.json === json && before.order === orders[index]) return;
      const row = { json, order: orders[index] };
      saved.set(id, row);
      changes.push({ table, id, row });
    });
    for (const id of [...saved.keys()]) {
      if (current.has(id)) continue;
      saved.delete(id);
      changes.push({ table, id, row: null });
    }
  }

  /** Keeps list order. Records added at the start or end do not force other rows to be rewritten. */
  private assignOrder(known: number[]): number[] {
    const first = known.findIndex((n) => !Number.isNaN(n));
    if (first === -1) return known.map((_, i) => i);
    const result = [...known];
    for (let i = first - 1; i >= 0; i -= 1) result[i] = result[i + 1] - 1;
    for (let i = first + 1; i < result.length; i += 1) {
      const isTail = known.slice(i).every((n) => Number.isNaN(n));
      if (Number.isNaN(result[i]) && isTail) {
        for (let j = i; j < result.length; j += 1) result[j] = result[j - 1] + 1;
        return result;
      }
      if (Number.isNaN(result[i]) || result[i] <= result[i - 1]) return known.map((_, j) => j);
    }
    return result;
  }

  private async writeWithRetry(changes: Change[]): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.write(changes);
      } catch (error) {
        if (attempt >= MAX_ATTEMPTS) throw error;
        await new Promise((resolve) => setTimeout(resolve, attempt * 200));
      }
    }
  }

  private async write(changes: Change[]): Promise<void> {
    const client = await this.pool.connect();
    let failure: Error | undefined;
    try {
      await client.query('BEGIN');
      for (const change of changes) {
        if ('counter' in change) {
          await client.query(
            'INSERT INTO counters (name, value) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value',
            [change.counter, change.value]
          );
          continue;
        }
        const { table, id, row } = change;
        if (!row) {
          await client.query(`DELETE FROM ${quote(table.name)} WHERE ${quote(table.key)} = $1`, [id]);
          continue;
        }
        const { values, extra } = toRow(table, JSON.parse(row.json));
        const columns = values.filter((_, i) => table.columns[i].name !== table.key);
        await client.query(upsertSql(table), [id, ...columns, extra, row.order]);
      }
      await client.query('COMMIT');
    } catch (error) {
      failure = error as Error;
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release(failure);
    }
  }
}
