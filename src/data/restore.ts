import type { SQLiteDatabase } from 'expo-sqlite';

import { putRow, readTables, replaceAll, type Backup, type Row, type Tables } from './backup';
import { DEFAULT_ROLES, seedRows } from './db';
import { write } from './repository';
import { sameName } from './rows';

/**
 * Puts a backup file together with what is in the app. Rows are matched by id, so nothing is there twice,
 * and nothing is taken out. A work goes as one piece with its events, money, crew and items:
 * mixing the two sides of one work could bring back a payment that was deleted.
 */

type Merge = {
  /** Nothing was ever added to the app, like after installing it again. The file then replaces the starting data. */
  isNew: boolean;
  added: { works: number; quotes: number };
  already: { works: number; quotes: number };
  /** In both, but not the same. */
  different: string[];
  /** False when the file has nothing that the app does not have. */
  hasChanges: boolean;
};

/** Everything that belongs to a work. Parents first, as the rows go back in this order. */
const PARTS = ['events', 'payments', 'expenses', 'items', 'crew_work', 'crew_events', 'crew_items', 'payouts'] as const;
type Work = { row: Row; parts: Record<(typeof PARTS)[number], Row[]> };

const byId = (rows: Row[]) => new Map(rows.map((row) => [row.id, row]));
const without = (row: Row, ...columns: string[]) =>
  JSON.stringify(Object.entries(row).filter(([column]) => !columns.includes(column)));

function worksOf(tables: Tables) {
  const works = new Map<Row[string], Work>();
  for (const row of tables.works) {
    works.set(row.id, {
      row, parts: { events: [], payments: [], expenses: [], items: [], crew_work: [], crew_events: [], crew_items: [], payouts: [] },
    });
  }
  const workOfCrew = new Map(tables.crew_work.map((row) => [row.id, row.work_id]));
  for (const part of PARTS) {
    for (const row of tables[part]) works.get(row.work_id ?? workOfCrew.get(row.crew_work_id) ?? null)?.parts[part].push(row);
  }
  return works;
}

/** The type id can differ when the type was deleted and added again. Its name is compared. */
const textOf = ({ row, parts }: Work) =>
  JSON.stringify([without(row, 'type_id'), ...PARTS.map((part) => parts[part].map((entry) => without(entry)).sort())]);

/** People and types added on two phones have two ids. The one with the same name in the app is used. */
function sameNames(app: Row[], file: Row[]) {
  const appIds = byId(app);
  const fileIds = byId(file);
  const free = app.filter((row) => !fileIds.has(row.id));
  const ids = new Map<Row[string], Row[string]>();
  for (const row of file) {
    if (appIds.has(row.id)) continue;
    const index = free.findIndex((other) => sameName(String(other.name), String(row.name)));
    if (index >= 0) ids.set(row.id, free.splice(index, 1)[0].id);
  }
  return (id: Row[string]) => ids.get(id) ?? id;
}

function isUntouched(app: Tables) {
  const types = new Map<Row[string], string>(seedRows().map((row) => [row.id, without(row)]));
  const setting = (key: string) => app.settings.find((row) => row.key === key)?.value ?? '[]';
  return app.works.length + app.quotes.length + app.people.length === 0
    && app.work_types.length === types.size && app.work_types.every((row) => types.get(row.id) === without(row))
    && setting('roles') === JSON.stringify(DEFAULT_ROLES) && setting('extra_fields') === '[]';
}

/** Compares the two sides, and lists the writes that put them together. Changes nothing itself. */
function plan(app: Tables, file: Tables, useFile: boolean) {
  const writes: ((db: SQLiteDatabase) => Promise<unknown>)[] = [];
  const put = (table: string, row: Row) => writes.push((db) => putRow(db, table, row));
  const merge: Merge = {
    isNew: isUntouched(app), added: { works: 0, quotes: 0 }, already: { works: 0, quotes: 0 }, different: [], hasChanges: true,
  };
  if (merge.isNew) {
    merge.added = { works: file.works.length, quotes: file.quotes.length };
    return { merge, writes: [(db: SQLiteDatabase) => replaceAll(db, file)] };
  }

  const typeId = sameNames(app.work_types, file.work_types);
  const personId = sameNames(app.people, file.people);

  const types = byId(app.work_types);
  const seeds = byId(seedRows());
  let order = Math.max(-1, ...app.work_types.map((row) => Number(row.sort_order)));
  for (const row of file.work_types) {
    const mine = types.get(typeId(row.id));
    if (!mine) {
      put('work_types', { ...row, sort_order: ++order });
      continue;
    }
    // Added on two phones: the one in the app stays.
    if (mine.id !== row.id) continue;
    const text = without(row, 'sort_order');
    const mineText = without(mine, 'sort_order');
    const seed = seeds.get(row.id);
    const seedText = seed && without(seed, 'sort_order');
    const nameTaken = app.work_types.some((other) => other.id !== row.id && sameName(String(other.name), String(row.name)));
    // A starting type that was never changed gives way to the one with prices.
    if (text === mineText || text === seedText || nameTaken) continue;
    if (mineText !== seedText) merge.different.push(`${mine.name} type`);
    if (useFile || mineText === seedText) put('work_types', { ...row, sort_order: mine.sort_order });
  }

  const people = byId(app.people);
  for (const row of file.people) {
    const mine = people.get(personId(row.id));
    if (!mine) put('people', row);
    else if ((!mine.phone && row.phone) || (!mine.role && row.role)) {
      put('people', { ...mine, phone: mine.phone || row.phone, role: mine.role || row.role });
    }
  }

  const works = worksOf(app);
  const fileWorks = worksOf({
    ...file,
    works: file.works.map((row) => ({ ...row, type_id: typeId(row.type_id) })),
    crew_work: file.crew_work.map((row) => ({ ...row, person_id: personId(row.person_id) })),
  });
  for (const [id, work] of fileWorks) {
    const mine = works.get(id);
    if (!mine) merge.added.works++;
    else {
      merge.already.works++;
      if (textOf(mine) === textOf(work)) continue;
      merge.different.push(String(mine.row.client));
      if (!useFile) continue;
    }
    put('works', work.row);
    if (mine) {
      // Their crew pay and payouts go with them.
      for (const table of ['events', 'payments', 'expenses', 'items', 'crew_work']) {
        writes.push((db) => db.runAsync(`DELETE FROM ${table} WHERE work_id = ?`, id));
      }
    }
    for (const part of PARTS) work.parts[part].forEach((row) => put(part, row));
  }

  const quotes = byId(app.quotes);
  for (const fileRow of file.quotes) {
    const row: Row = { ...fileRow, type_id: typeId(fileRow.type_id) };
    const mine = quotes.get(row.id);
    if (!mine) {
      merge.added.quotes++;
      put('quotes', row);
      continue;
    }
    merge.already.quotes++;
    // A quote that became a work on either side keeps that work, so it is not made into a second one.
    const work = mine.work_id ?? row.work_id;
    const linked: Row = work ? { status: 'accepted', work_id: work } : {};
    const [ours, theirs]: Row[] = [{ ...mine, ...linked }, { ...row, ...linked }];
    const same = without(ours, 'type_id', 'work_id') === without(theirs, 'type_id', 'work_id');
    if (!same) merge.different.push(mine.client ? `the quote for ${mine.client}` : 'a quote with no name');
    const result = !same && useFile ? theirs : ours;
    if (without(result) !== without(mine)) put('quotes', result);
  }

  for (const key of ['roles', 'extra_fields']) {
    const list = (rows: Row[]): string[] => JSON.parse(String(rows.find((row) => row.key === key)?.value ?? '[]'));
    const mine = list(app.settings);
    const more = list(file.settings).filter((name) => !mine.some((other) => sameName(other, name)));
    if (more.length > 0) put('settings', { key, value: JSON.stringify([...mine, ...more]) });
  }

  merge.hasChanges = writes.length > 0 || merge.different.length > 0;
  return { merge, writes };
}

/** What restoring this file would do. Changes nothing. */
export const compareBackup = (db: SQLiteDatabase, backup: Backup) =>
  write(db, async () => plan(await readTables(db), backup.tables, false).merge);

/** Adds what the app does not have. For what is in both but not the same, "useFile" says which side stays. */
export const restoreBackup = (db: SQLiteDatabase, backup: Backup, useFile = false) =>
  write(db, async () => {
    const { merge, writes } = plan(await readTables(db), backup.tables, useFile);
    for (const run of writes) await run(db);
    return merge;
  });
