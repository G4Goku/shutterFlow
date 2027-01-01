import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { workTypeSeed } from './seed';

/** The app's first name. Never change it: a new name would open an empty database. */
export const DB_NAME = 'shutterflow.db';

/** Money is whole rupees. Dates are text like 2027-01-09. Lists are JSON text. */
export const SCHEMA_V1 = `
CREATE TABLE work_types (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, icon_key TEXT NOT NULL,
  events TEXT NOT NULL, items TEXT NOT NULL, quote_items TEXT NOT NULL,
  pdf_heading TEXT NOT NULL, quote_note TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL
);
CREATE TABLE works (
  id TEXT PRIMARY KEY, type_id TEXT NOT NULL, type_name TEXT NOT NULL, icon_key TEXT NOT NULL,
  client TEXT NOT NULL, phone TEXT, budget INTEGER NOT NULL DEFAULT 0,
  extra_values TEXT NOT NULL DEFAULT '{}', notes TEXT NOT NULL DEFAULT '',
  is_finished INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE events (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  name TEXT NOT NULL, date TEXT NOT NULL, place TEXT NOT NULL, is_done INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE payments (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  name TEXT NOT NULL, amount INTEGER NOT NULL, date TEXT NOT NULL, method TEXT NOT NULL
);
CREATE TABLE people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT, role TEXT
);
CREATE TABLE crew_work (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id), role TEXT NOT NULL,
  event_ids TEXT NOT NULL DEFAULT '[]', agreed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE payouts (
  id TEXT PRIMARY KEY, crew_work_id TEXT NOT NULL REFERENCES crew_work(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, date TEXT NOT NULL
);
CREATE TABLE items (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  name TEXT NOT NULL, promised_on TEXT, delivered_on TEXT
);
CREATE TABLE quotes (
  id TEXT PRIMARY KEY, type_id TEXT NOT NULL, type_name TEXT NOT NULL, icon_key TEXT NOT NULL,
  client TEXT NOT NULL, phone TEXT, pdf_heading TEXT NOT NULL,
  events TEXT NOT NULL, items TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  discount INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL, work_id TEXT REFERENCES works(id) ON DELETE SET NULL
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX events_by_work ON events(work_id);
CREATE INDEX payments_by_work ON payments(work_id);
CREATE INDEX crew_by_work ON crew_work(work_id);
CREATE INDEX items_by_work ON items(work_id);
`;

/** Each event a person worked has its own pay. */
export const SCHEMA_V2 = `
CREATE TABLE crew_events (
  crew_work_id TEXT NOT NULL REFERENCES crew_work(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  pay INTEGER NOT NULL,
  PRIMARY KEY (crew_work_id, event_id)
);
CREATE INDEX crew_events_by_event ON crew_events(event_id);
CREATE UNIQUE INDEX one_entry_per_person ON crew_work(work_id, person_id);
ALTER TABLE crew_work DROP COLUMN event_ids;
ALTER TABLE crew_work DROP COLUMN agreed;
`;

/** What a work cost besides the crew: travel, food and so on. */
export const SCHEMA_V3 = `
CREATE TABLE expenses (
  id TEXT PRIMARY KEY, work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, date TEXT NOT NULL
);
CREATE INDEX expenses_by_work ON expenses(work_id);
`;

/** A person can also be responsible for items to deliver, with pay for each. 0 means it is part of their other pay. */
export const SCHEMA_V4 = `
CREATE TABLE crew_items (
  crew_work_id TEXT NOT NULL REFERENCES crew_work(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  pay INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (crew_work_id, item_id)
);
CREATE INDEX crew_items_by_item ON crew_items(item_id);
`;

const EVENT_ROLES = ['Second camera', 'Video', 'Assistant'];
const DELIVERY_ROLES = ['Album design', 'Photo editing', 'Video editing'];
/** What a new app starts with. */
export const DEFAULT_ROLES = [...EVENT_ROLES, ...DELIVERY_ROLES];

/** The starting work types as rows, with the columns in the order of the table. */
export const seedRows = () => workTypeSeed.map((type, index) => ({
  id: type.id, name: type.name, icon_key: type.iconKey, events: JSON.stringify(type.events), items: JSON.stringify(type.items),
  quote_items: JSON.stringify(type.quoteItems), pdf_heading: type.pdfHeading, quote_note: type.quoteNote, sort_order: index,
}));

/** Runs when the app opens. For later changes add "if (version < 5)" below, never edit V1 to V4. */
export async function openStorage(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V1);
      for (const row of seedRows()) {
        await db.runAsync(
          `INSERT INTO work_types
             (id, name, icon_key, events, items, quote_items, pdf_heading, quote_note, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, Object.values(row));
      }
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?), (?, ?)',
        'roles', JSON.stringify(EVENT_ROLES),
        'extra_fields', JSON.stringify([]));
      await db.execAsync('PRAGMA user_version = 1');
    });
  }
  if (version < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V2);
      await db.execAsync('PRAGMA user_version = 2');
    });
  }
  if (version < 3) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V3);
      await db.execAsync('PRAGMA user_version = 3');
    });
  }
  if (version < 4) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(SCHEMA_V4);
      // The roles that were there stay, in the same order.
      const saved = await db.getFirstAsync<{ value: string }>(`SELECT value FROM settings WHERE key = 'roles'`);
      const roles: string[] = saved ? JSON.parse(saved.value) : [];
      const isThere = (name: string) => roles.some((role) => role.trim().toLowerCase() === name.toLowerCase());
      await db.runAsync(`INSERT OR REPLACE INTO settings (key, value) VALUES ('roles', ?)`,
        JSON.stringify([...roles, ...DELIVERY_ROLES.filter((name) => !isThere(name))]));
      await db.execAsync('PRAGMA user_version = 4');
    });
  }
}

const refreshers = new Set<() => void>();

/** Asks every open screen to read again. Called after each write, so a cancelled one is not left on screen. */
export function refreshRows() {
  refreshers.forEach((refresh) => refresh());
}

/** Like useRows, but undefined until the first read is done. */
export function useLoadedRows<T>(sql: string, params: (string | number | null)[] = []) {
  const db = useSQLiteContext();
  const key = JSON.stringify(params);
  const [result, setResult] = useState<{ key: string; rows: T[] }>();

  useEffect(() => {
    let active = true;
    let latest = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      const turn = ++latest;
      try {
        const rows = await db.getAllAsync<T>(sql, JSON.parse(key));
        if (active && turn === latest) setResult({ key, rows });
      } catch (error) {
        console.warn('Could not read the saved data.', error);
      }
    };
    // One save can change many rows. Read once for all of them.
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 16);
    };
    void load();
    refreshers.add(soon);
    const sub = addDatabaseChangeListener(soon);
    return () => {
      active = false;
      clearTimeout(timer);
      refreshers.delete(soon);
      sub.remove();
    };
  }, [db, sql, key]);

  return result?.key === key ? result.rows : undefined;
}

/** Reads rows and reads them again whenever the database changes. */
export function useRows<T>(sql: string, params: (string | number | null)[] = []) {
  return useLoadedRows<T>(sql, params) ?? [];
}
