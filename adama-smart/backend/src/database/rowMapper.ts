import type { ColumnDef, ColumnType, TableDef } from './tables';

type JsonRecord = Record<string, unknown>;

/** PostgreSQL rejects NUL characters and broken surrogate pairs, so clean them before saving. */
function cleanString(value: string): string {
  return value.replaceAll('\u0000', '').toWellFormed();
}

function cleanJson(value: unknown): unknown {
  if (typeof value === 'string') return cleanString(value);
  if (Array.isArray(value)) return value.map(cleanJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [cleanString(k), cleanJson(v)]));
  }
  return value;
}

function isIsoTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

function fitsColumn(type: ColumnType, value: unknown): boolean {
  switch (type) {
    case 'TEXT':
      return typeof value === 'string';
    case 'NUMERIC':
      return typeof value === 'number';
    case 'BOOLEAN':
      return typeof value === 'boolean';
    case 'TIMESTAMPTZ':
      return typeof value === 'string' && isIsoTimestamp(value);
    case 'DATE':
      return typeof value === 'string' && isIsoTimestamp(`${value}T00:00:00.000Z`);
    case 'JSONB':
      return value !== null;
  }
}

/**
 * Converts an app record into column values. Anything without a matching column,
 * or that does not fit its column type, goes into `extra`, so no data is ever lost.
 */
export function toRow(table: TableDef, record: JsonRecord): { values: unknown[]; extra: string | null } {
  const rest = cleanJson(record) as JsonRecord;
  const values = table.columns.map((column: ColumnDef) => {
    const value = rest[column.field];
    if (value === undefined || !fitsColumn(column.type, value)) return null;
    delete rest[column.field];
    return column.type === 'JSONB' ? JSON.stringify(value) : value;
  });
  return { values, extra: Object.keys(rest).length > 0 ? JSON.stringify(rest) : null };
}

export function fromRow<T>(table: TableDef, row: JsonRecord): T {
  const record: JsonRecord = {};
  for (const column of table.columns) {
    const value = row[column.name];
    if (value !== null && value !== undefined) record[column.field] = value;
  }
  return Object.assign(record, row.extra) as T;
}
