import type { SQLiteDatabase } from 'expo-sqlite';

import { isIsoDate } from './dates';
import { write } from './repository';

/** Raise this when a table changes, and teach readBackup to accept the older files. */
export const BACKUP_VERSION = 3;

/** Tables that older backup files do not have yet, with the version that added them. */
const ADDED_IN: Record<string, number> = { expenses: 2, crew_items: 3 };

type Kind =
  | 'text' | 'text?' | 'int' | 'flag' | 'date' | 'date?' | 'json'
  | 'names' | 'quoteEvents' | 'quoteItems' | 'values' | 'status';
export type Row = Record<string, string | number | null>;
export type Tables = Record<string, Row[]>;
/** The app was called ShutterFlow. The mark in the file stays, so old and new backups both restore. */
export type Backup = { app: 'ShutterFlow'; version: number; exportedAt: string; tables: Tables };

/** Parents come before children, so rows can go back in this order. */
const TABLES: Record<string, Record<string, Kind>> = {
  work_types: {
    id: 'text', name: 'text', icon_key: 'text', events: 'quoteEvents', items: 'names', quote_items: 'quoteItems',
    pdf_heading: 'text', quote_note: 'text', sort_order: 'int',
  },
  works: {
    id: 'text', type_id: 'text', type_name: 'text', icon_key: 'text', client: 'text', phone: 'text?', budget: 'int',
    extra_values: 'values', notes: 'text', is_finished: 'flag', created_at: 'text',
  },
  events: { id: 'text', work_id: 'text', name: 'text', date: 'date', place: 'text', is_done: 'flag' },
  payments: { id: 'text', work_id: 'text', name: 'text', amount: 'int', date: 'date', method: 'text' },
  expenses: { id: 'text', work_id: 'text', category: 'text', note: 'text', amount: 'int', date: 'date' },
  people: { id: 'text', name: 'text', phone: 'text?', role: 'text?' },
  crew_work: { id: 'text', work_id: 'text', person_id: 'text', role: 'text' },
  crew_events: { crew_work_id: 'text', event_id: 'text', pay: 'int' },
  payouts: { id: 'text', crew_work_id: 'text', amount: 'int', date: 'date' },
  items: { id: 'text', work_id: 'text', name: 'text', promised_on: 'date?', delivered_on: 'date?' },
  crew_items: { crew_work_id: 'text', item_id: 'text', pay: 'int' },
  quotes: {
    id: 'text', type_id: 'text', type_name: 'text', icon_key: 'text', client: 'text', phone: 'text?',
    pdf_heading: 'text', events: 'quoteEvents', items: 'quoteItems', note: 'text', discount: 'int',
    status: 'status', created_at: 'text', work_id: 'text?',
  },
  settings: { key: 'text', value: 'json' },
};

const LINKS: [table: string, column: string, parent: string][] = [
  ['events', 'work_id', 'works'], ['payments', 'work_id', 'works'], ['expenses', 'work_id', 'works'], ['items', 'work_id', 'works'],
  ['crew_work', 'work_id', 'works'], ['crew_work', 'person_id', 'people'],
  ['crew_events', 'crew_work_id', 'crew_work'], ['crew_events', 'event_id', 'events'],
  ['crew_items', 'crew_work_id', 'crew_work'], ['crew_items', 'item_id', 'items'],
  ['payouts', 'crew_work_id', 'crew_work'], ['quotes', 'work_id', 'works'],
];

const isText = (value: unknown): value is string => typeof value === 'string';
const isAmount = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isPriced = (value: unknown): value is Record<string, unknown> =>
  isObject(value) && isText(value.name) && isAmount(value.price) && typeof value.isOn === 'boolean';
const listOf = (value: unknown, check: (entry: unknown) => boolean) => Array.isArray(value) && value.every(check);

function parsed(value: unknown, check: (data: unknown) => boolean) {
  if (!isText(value)) return false;
  try {
    return check(JSON.parse(value));
  } catch {
    return false;
  }
}

const CHECKS: Record<Kind, (value: unknown) => boolean> = {
  text: isText,
  'text?': (value) => value === null || isText(value),
  int: isAmount,
  flag: (value) => value === 0 || value === 1,
  date: isIsoDate,
  'date?': (value) => value === null || isIsoDate(value),
  json: (value) => parsed(value, () => true),
  names: (value) => parsed(value, (data) => listOf(data, isText)),
  quoteEvents: (value) => parsed(value, (data) =>
    listOf(data, (entry) => isPriced(entry) && listOf(entry.crewLines, isText))),
  quoteItems: (value) => parsed(value, (data) => listOf(data, isPriced)),
  values: (value) => parsed(value, (data) => isObject(data) && Object.values(data).every(isText)),
  status: (value) => value === 'draft' || value === 'sent' || value === 'accepted',
};

const broken = (why: string) => new Error(`This backup file is not complete (${why}). Nothing was changed.`);

/** Checks the whole file and throws when anything is wrong. Does not touch the database. */
export function readBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This is not a ZF ADMIN backup file. Nothing was changed.');
  }
  if (!isObject(data) || data.app !== 'ShutterFlow' || !isObject(data.tables)) {
    throw new Error('This is not a ZF ADMIN backup file. Nothing was changed.');
  }
  if (!Number.isInteger(data.version) || (data.version as number) < 1) throw broken('no version');
  if ((data.version as number) > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer ZF ADMIN. Update the app first. Nothing was changed.');
  }
  if (!isText(data.exportedAt) || Number.isNaN(Date.parse(data.exportedAt))) throw broken('no date');

  const tables: Tables = {};
  const ids: Record<string, Set<unknown>> = {};
  for (const [table, columns] of Object.entries(TABLES)) {
    const isNewer = (ADDED_IN[table] ?? 1) > (data.version as number);
    const rows = data.tables[table] ?? (isNewer ? [] : undefined);
    if (!Array.isArray(rows)) throw broken(`${table} is missing`);
    const seen = new Set<unknown>();
    tables[table] = rows.map((row: unknown) => {
      if (!isObject(row)) throw broken(table);
      const copy: Row = {};
      for (const [column, kind] of Object.entries(columns)) {
        if (!CHECKS[kind](row[column])) throw broken(`${table}, ${column}`);
        copy[column] = row[column] as Row[string];
      }
      const id = table === 'crew_events' ? `${copy.crew_work_id} ${copy.event_id}`
        : table === 'crew_items' ? `${copy.crew_work_id} ${copy.item_id}`
        : table === 'settings' ? copy.key : copy.id;
      if (seen.has(id)) throw broken(`${table} is repeated`);
      seen.add(id);
      return copy;
    });
    ids[table] = seen;
  }
  for (const [table, column, parent] of LINKS) {
    const lost = tables[table].some((row) => row[column] !== null && !ids[parent].has(row[column]));
    if (lost) throw broken(`${table} without its ${parent}`);
  }
  if (tables.work_types.length === 0) throw broken('no work types');
  for (const row of tables.settings) {
    const isList = row.key === 'roles' || row.key === 'extra_fields';
    if (!(isList ? CHECKS.names(row.value) : row.key !== 'last_backup' || parsed(row.value, isText))) {
      throw broken('settings');
    }
  }
  return { app: 'ShutterFlow', version: data.version as number, exportedAt: data.exportedAt, tables };
}

/** Every row of every table, oldest first. Call it inside write(), so it never sees half of a save. */
export async function readTables(db: SQLiteDatabase) {
  const tables: Tables = {};
  for (const [table, columns] of Object.entries(TABLES)) {
    tables[table] = await db.getAllAsync<Row>(`SELECT ${Object.keys(columns).join(', ')} FROM ${table} ORDER BY rowid`);
  }
  return tables;
}

/** Every table as one JSON text. */
export function makeBackup(db: SQLiteDatabase): Promise<string> {
  return write(db, async () => {
    const backup: Backup = {
      app: 'ShutterFlow', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables: await readTables(db),
    };
    return JSON.stringify(backup);
  });
}

/** Adds a row, or changes the one with the same id. Rows without an id of their own are only added. */
export function putRow(db: SQLiteDatabase, table: string, row: Row) {
  const names = Object.keys(TABLES[table]);
  const key = names.find((name) => name === 'id' || name === 'key');
  const update = key
    ? ` ON CONFLICT (${key}) DO UPDATE SET ${names.slice(1).map((name) => `${name} = excluded.${name}`).join(', ')}` : '';
  return db.runAsync(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})${update}`,
    names.map((name) => row[name]));
}

/** Puts the file in place of everything. Call it inside write(), so the old data stays if any row fails. */
export async function replaceAll(db: SQLiteDatabase, tables: Tables) {
  for (const table of Object.keys(TABLES).reverse()) await db.runAsync(`DELETE FROM ${table}`);
  for (const table of Object.keys(TABLES)) {
    for (const row of tables[table]) await putRow(db, table, row);
  }
  await db.runAsync(`INSERT OR IGNORE INTO settings (key, value) VALUES ('roles', '[]'), ('extra_fields', '[]')`);
}
