import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Quote, QuoteEvent, QuoteItem } from '@/quote/types';

import { today } from './dates';
import { refreshRows } from './db';
import {
  sameName, type EventRow, type ExpenseRow, type ItemRow, type PaymentRow, type PersonRow, type WorkTypeRow,
} from './rows';

/**
 * Every insert, update and delete.
 * An Error thrown here has a message that can be shown to the user as it is.
 */

type Db = SQLiteDatabase;

let last: Promise<unknown> = Promise.resolve();

/** Runs one write at a time, each in its own transaction: all of it is saved, or none of it. */
export function write<T>(db: Db, job: () => Promise<T>): Promise<T> {
  const run = last.then(async () => {
    let result!: T;
    await db.withTransactionAsync(async () => {
      result = await job();
    });
    return result;
  });
  last = run.catch(() => undefined);
  return run.finally(refreshRows);
}

export const newId = () => Crypto.randomUUID();
/** Runs the same change for every id: all of them, or none. The id is the last value in the SQL. */
const forEach = (db: Db, ids: string[], sql: string, ...values: (string | number | null)[]) =>
  write(db, async () => {
    for (const id of ids) await db.runAsync(sql, ...values, id);
  });

/** Deletes the selected rows of a list. What belongs to them goes too, as when deleting one. */
export const deleteRows = (
  db: Db, table: 'works' | 'quotes' | 'events' | 'payments' | 'expenses' | 'items' | 'crew_work', ids: string[],
) => forEach(db, ids, `DELETE FROM ${table} WHERE id = ?`);

const clean = (text: string | null | undefined) => text?.trim() || null;

// ---------- Work types ----------

async function readType(db: Db, id: string) {
  const row = await db.getFirstAsync<WorkTypeRow>('SELECT * FROM work_types WHERE id = ?', id);
  if (!row) throw new Error('This work type was removed.');
  return row;
}

async function checkTypeName(db: Db, name: string, exceptId = '') {
  if (!name.trim()) throw new Error('Type a name first.');
  const rows = await db.getAllAsync<{ name: string }>('SELECT name FROM work_types WHERE id <> ?', exceptId);
  if (rows.some((row) => sameName(row.name, name))) throw new Error(`${name.trim()} is already there.`);
}

export const newEvent = (name: string): QuoteEvent => ({
  name, price: 0, crewLines: ['One Traditional Photographer'], isOn: true,
});

export function addWorkType(db: Db, name: string, events: string[]) {
  return write(db, async () => {
    await checkTypeName(db, name);
    const id = newId();
    const items = ['Edited photos'];
    await db.runAsync(
      `INSERT INTO work_types (id, name, icon_key, events, items, quote_items, pdf_heading, quote_note, sort_order)
       VALUES (?, ?, 'camera', ?, ?, ?, ?, '', (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM work_types))`,
      id, name.trim(), JSON.stringify(events.map(newEvent)), JSON.stringify(items),
      JSON.stringify(items.map((item): QuoteItem => ({ name: item, price: 0, isOn: true }))), name.trim(),
    );
    return id;
  });
}

export function updateWorkType(db: Db, id: string, change: { name: string; pdfHeading: string; quoteNote: string }) {
  return write(db, async () => {
    await checkTypeName(db, change.name, id);
    await db.runAsync('UPDATE work_types SET name = ?, pdf_heading = ?, quote_note = ? WHERE id = ?',
      change.name.trim(), change.pdfHeading.trim() || change.name.trim(), change.quoteNote.trim(), id);
  });
}

export function deleteWorkType(db: Db, id: string) {
  return write(db, async () => {
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM work_types');
    if ((row?.n ?? 0) <= 1) throw new Error('Keep at least one work type.');
    await db.runAsync('DELETE FROM work_types WHERE id = ?', id);
  });
}

function changeList<T>(
  db: Db, id: string, column: 'events' | 'items' | 'quote_items', nameOf: (entry: T) => string,
  change: (list: T[]) => T[],
) {
  return write(db, async () => {
    const list = change(JSON.parse((await readType(db, id))[column]));
    const names = list.map((entry) => nameOf(entry).trim());
    if (names.some((name) => !name)) throw new Error('Type a name first.');
    const repeated = names.find((name, i) => names.findIndex((other) => sameName(other, name)) !== i);
    if (repeated) throw new Error(`${repeated} is already there.`);
    await db.runAsync(`UPDATE work_types SET ${column} = ? WHERE id = ?`, JSON.stringify(list), id);
  });
}

export const changeTypeEvents = (db: Db, id: string, change: (list: QuoteEvent[]) => QuoteEvent[]) =>
  changeList<QuoteEvent>(db, id, 'events', (event) => event.name, change);
export const changeTypeItems = (db: Db, id: string, change: (list: string[]) => string[]) =>
  changeList<string>(db, id, 'items', (item) => item, change);
export const changeTypeQuoteItems = (db: Db, id: string, change: (list: QuoteItem[]) => QuoteItem[]) =>
  changeList<QuoteItem>(db, id, 'quote_items', (item) => item.name, change);

// ---------- Works ----------

export type NewWork = {
  typeId: string; typeName: string; iconKey: string; client: string; phone: string; budget: number;
  extraValues: Record<string, string>; events: { name: string; date: string; place: string }[]; items: string[];
  /** The quote this work was made from, if any. It becomes accepted and linked. */
  quoteId?: string;
};

export function addWork(db: Db, work: NewWork) {
  return write(db, async () => {
    const id = newId();
    await db.runAsync(
      `INSERT INTO works (id, type_id, type_name, icon_key, client, phone, budget, extra_values, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, work.typeId, work.typeName, work.iconKey, work.client.trim(), clean(work.phone), work.budget,
      JSON.stringify(work.extraValues), new Date().toISOString(),
    );
    for (const event of work.events) {
      await db.runAsync('INSERT INTO events (id, work_id, name, date, place) VALUES (?, ?, ?, ?, ?)',
        newId(), id, event.name.trim(), event.date, event.place.trim());
    }
    for (const item of work.items) {
      await db.runAsync('INSERT INTO items (id, work_id, name) VALUES (?, ?, ?)', newId(), id, item);
    }
    if (work.quoteId) {
      await db.runAsync(`UPDATE quotes SET status = 'accepted', work_id = ? WHERE id = ?`, id, work.quoteId);
    }
    return id;
  });
}

export function updateWork(
  db: Db, id: string,
  work: { client: string; phone: string; budget: number; notes: string; extraValues: Record<string, string> },
) {
  return write(db, () =>
    db.runAsync('UPDATE works SET client = ?, phone = ?, budget = ?, notes = ?, extra_values = ? WHERE id = ?',
      work.client.trim(), clean(work.phone), work.budget, work.notes.trim(), JSON.stringify(work.extraValues), id));
}

export const setWorksFinished = (db: Db, ids: string[], finished: boolean) =>
  forEach(db, ids, 'UPDATE works SET is_finished = ? WHERE id = ?', finished ? 1 : 0);

/** The database removes the events, payments, expenses, crew entries, payouts and items with it. */
export const deleteWork = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM works WHERE id = ?', id));

// ---------- Events ----------

export type EventInput = Pick<EventRow, 'name' | 'date' | 'place'>;

export const addEvent = (db: Db, workId: string, event: EventInput) =>
  write(db, () => db.runAsync('INSERT INTO events (id, work_id, name, date, place) VALUES (?, ?, ?, ?, ?)',
    newId(), workId, event.name.trim(), event.date, event.place.trim()));

export const updateEvent = (db: Db, id: string, event: EventInput) =>
  write(db, () => db.runAsync('UPDATE events SET name = ?, date = ?, place = ? WHERE id = ?',
    event.name.trim(), event.date, event.place.trim(), id));

export const setEventsDone = (db: Db, ids: string[], done: boolean) =>
  forEach(db, ids, 'UPDATE events SET is_done = ? WHERE id = ?', done ? 1 : 0);

export const peopleOnEvent = async (db: Db, eventId: string) =>
  (await db.getAllAsync<{ name: string }>(
    `SELECT p.name FROM crew_events ce JOIN crew_work c ON c.id = ce.crew_work_id JOIN people p ON p.id = c.person_id
     WHERE ce.event_id = ? ORDER BY p.name`, eventId)).map((row) => row.name);

export const deleteEvent = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM events WHERE id = ?', id));

// ---------- Payments from the client ----------

export type PaymentInput = Pick<PaymentRow, 'name' | 'amount' | 'date' | 'method'>;

export const addPayment = (db: Db, workId: string, payment: PaymentInput) =>
  write(db, () => db.runAsync(
    'INSERT INTO payments (id, work_id, name, amount, date, method) VALUES (?, ?, ?, ?, ?, ?)',
    newId(), workId, payment.name.trim(), payment.amount, payment.date, payment.method));

export const updatePayment = (db: Db, id: string, payment: PaymentInput) =>
  write(db, () => db.runAsync('UPDATE payments SET name = ?, amount = ?, date = ?, method = ? WHERE id = ?',
    payment.name.trim(), payment.amount, payment.date, payment.method, id));

/** Records what each client still owes as one payment. What is due is read here, so a second tap adds nothing. */
export const settleWorks = (db: Db, workIds: string[], date: string, method: string) =>
  write(db, async () => {
    for (const id of workIds) {
      const row = await db.getFirstAsync<{ due: number }>(
        `SELECT budget - (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE work_id = works.id) AS due
         FROM works WHERE id = ?`, id);
      if (!row || row.due <= 0) continue;
      await db.runAsync(
        `INSERT INTO payments (id, work_id, name, amount, date, method) VALUES (?, ?, 'Balance', ?, ?, ?)`,
        newId(), id, row.due, date, method);
    }
  });

export const deletePayment = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM payments WHERE id = ?', id));

// ---------- Other expenses ----------

export type ExpenseInput = Pick<ExpenseRow, 'category' | 'note' | 'amount' | 'date'>;

export const addExpense = (db: Db, workId: string, expense: ExpenseInput) =>
  write(db, () => db.runAsync(
    'INSERT INTO expenses (id, work_id, category, note, amount, date) VALUES (?, ?, ?, ?, ?, ?)',
    newId(), workId, expense.category, expense.note.trim(), expense.amount, expense.date));

export const updateExpense = (db: Db, id: string, expense: ExpenseInput) =>
  write(db, () => db.runAsync('UPDATE expenses SET category = ?, note = ?, amount = ?, date = ? WHERE id = ?',
    expense.category, expense.note.trim(), expense.amount, expense.date, id));

export const deleteExpense = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM expenses WHERE id = ?', id));

// ---------- People ----------

export function updatePerson(db: Db, id: string, person: { name: string; phone: string }) {
  return write(db, async () => {
    const rows = await db.getAllAsync<PersonRow>('SELECT * FROM people WHERE id <> ?', id);
    if (rows.some((row) => sameName(row.name, person.name))) {
      throw new Error(`${person.name.trim()} is already there.`);
    }
    await db.runAsync('UPDATE people SET name = ?, phone = ? WHERE id = ?', person.name.trim(), clean(person.phone), id);
  });
}

export function deletePerson(db: Db, id: string) {
  return write(db, async () => {
    const works = await db.getAllAsync<{ client: string }>(
      'SELECT w.client FROM crew_work c JOIN works w ON w.id = c.work_id WHERE c.person_id = ?', id);
    if (works.length > 0) {
      throw new Error(`Still part of ${works.map((work) => work.client).join(', ')}. Remove them there first.`);
    }
    await db.runAsync('DELETE FROM people WHERE id = ?', id);
  });
}

// ---------- Crew of a work ----------

/** A person can work events, be responsible for items, or both. */
export type CrewInput = {
  name: string; phone: string; role: string; pay: { eventId: string; pay: number }[]; items: { itemId: string; pay: number }[];
};

async function savePay(db: Db, crewId: string, { pay, items }: Pick<CrewInput, 'pay' | 'items'>) {
  if (pay.length + items.length === 0) throw new Error('Switch on an event they work or an item they deliver.');
  const paid = await db.getFirstAsync<{ sum: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS sum FROM payouts WHERE crew_work_id = ?', crewId);
  if ([...pay, ...items].reduce((sum, entry) => sum + entry.pay, 0) < (paid?.sum ?? 0)) {
    throw new Error('The total cannot be less than what is already paid.');
  }
  await db.runAsync('DELETE FROM crew_events WHERE crew_work_id = ?', crewId);
  for (const entry of pay) {
    await db.runAsync('INSERT INTO crew_events (crew_work_id, event_id, pay) VALUES (?, ?, ?)',
      crewId, entry.eventId, entry.pay);
  }
  await db.runAsync('DELETE FROM crew_items WHERE crew_work_id = ?', crewId);
  for (const entry of items) {
    await db.runAsync('INSERT INTO crew_items (crew_work_id, item_id, pay) VALUES (?, ?, ?)',
      crewId, entry.itemId, entry.pay);
  }
}

/** Uses the saved person with this name, or saves a new one. */
export function addCrew(db: Db, workId: string, crew: CrewInput) {
  return write(db, async () => {
    const people = await db.getAllAsync<PersonRow>('SELECT * FROM people');
    const saved = people.find((person) => sameName(person.name, crew.name));
    const personId = saved?.id ?? newId();
    if (saved) {
      await db.runAsync('UPDATE people SET role = ?, phone = COALESCE(?, phone) WHERE id = ?',
        crew.role, clean(crew.phone), personId);
    } else {
      await db.runAsync('INSERT INTO people (id, name, phone, role) VALUES (?, ?, ?, ?)',
        personId, crew.name.trim(), clean(crew.phone), crew.role);
    }
    const there = await db.getFirstAsync(
      'SELECT id FROM crew_work WHERE work_id = ? AND person_id = ?', workId, personId);
    if (there) throw new Error(`${crew.name.trim()} is already added to this work.`);
    const id = newId();
    await db.runAsync('INSERT INTO crew_work (id, work_id, person_id, role) VALUES (?, ?, ?, ?)',
      id, workId, personId, crew.role);
    await savePay(db, id, crew);
    return id;
  });
}

export function updateCrew(db: Db, crewId: string, crew: Pick<CrewInput, 'role' | 'pay' | 'items'>) {
  return write(db, async () => {
    await db.runAsync('UPDATE crew_work SET role = ? WHERE id = ?', crew.role, crewId);
    await savePay(db, crewId, crew);
  });
}

export const deleteCrew = (db: Db, crewId: string) =>
  write(db, () => db.runAsync('DELETE FROM crew_work WHERE id = ?', crewId));

async function leftFor(db: Db, crewId: string, exceptId = '') {
  const row = await db.getFirstAsync<{ left: number }>(
    `SELECT (SELECT COALESCE(SUM(pay), 0) FROM crew_events WHERE crew_work_id = ?) +
            (SELECT COALESCE(SUM(pay), 0) FROM crew_items WHERE crew_work_id = ?) -
            (SELECT COALESCE(SUM(amount), 0) FROM payouts WHERE crew_work_id = ? AND id <> ?) AS left`,
    crewId, crewId, crewId, exceptId);
  return row?.left ?? 0;
}

async function checkPayout(db: Db, crewId: string, amount: number, exceptId = '') {
  if (amount <= 0) throw new Error('Type an amount above 0.');
  if (amount > await leftFor(db, crewId, exceptId)) throw new Error('This is more than what is left to pay.');
}

export const addPayout = (db: Db, crewId: string, amount: number, date: string) =>
  write(db, async () => {
    await checkPayout(db, crewId, amount);
    await db.runAsync('INSERT INTO payouts (id, crew_work_id, amount, date) VALUES (?, ?, ?, ?)',
      newId(), crewId, amount, date);
  });

/** Pays each person all that is left. That is read here, so a second tap adds nothing. */
export const settleCrew = (db: Db, crewIds: string[], date: string) =>
  write(db, async () => {
    for (const id of crewIds) {
      const left = await leftFor(db, id);
      if (left <= 0) continue;
      await db.runAsync('INSERT INTO payouts (id, crew_work_id, amount, date) VALUES (?, ?, ?, ?)', newId(), id, left, date);
    }
  });

export const updatePayout = (db: Db, id: string, crewId: string, amount: number, date: string) =>
  write(db, async () => {
    await checkPayout(db, crewId, amount, id);
    await db.runAsync('UPDATE payouts SET amount = ?, date = ? WHERE id = ?', amount, date, id);
  });

export const deletePayout = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM payouts WHERE id = ?', id));

// ---------- Items to deliver ----------

export type ItemInput = Pick<ItemRow, 'name' | 'promised_on'>;

export const addItem = (db: Db, workId: string, item: ItemInput) =>
  write(db, async () => {
    const id = newId();
    await db.runAsync('INSERT INTO items (id, work_id, name, promised_on) VALUES (?, ?, ?, ?)',
      id, workId, item.name.trim(), item.promised_on);
    return id;
  });

export const updateItem = (db: Db, id: string, item: ItemInput) =>
  write(db, () => db.runAsync('UPDATE items SET name = ?, promised_on = ? WHERE id = ?',
    item.name.trim(), item.promised_on, id));

/** Items already delivered keep the date they have. */
export const setItemsDelivered = (db: Db, ids: string[], delivered: boolean) =>
  delivered
    ? forEach(db, ids, 'UPDATE items SET delivered_on = COALESCE(delivered_on, ?) WHERE id = ?', today())
    : forEach(db, ids, 'UPDATE items SET delivered_on = NULL WHERE id = ?');

export const deleteItem = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM items WHERE id = ?', id));

// ---------- Quotes ----------

/** Adds the quote or updates it. Its status and linked work are changed only by the functions below. */
export function saveQuote(db: Db, quote: Quote) {
  return write(db, () => db.runAsync(
    `INSERT INTO quotes (id, type_id, type_name, icon_key, client, phone, pdf_heading, events, items, note, discount,
                         status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
     ON CONFLICT (id) DO UPDATE SET type_id = excluded.type_id, type_name = excluded.type_name,
       icon_key = excluded.icon_key, client = excluded.client, phone = excluded.phone,
       pdf_heading = excluded.pdf_heading, events = excluded.events, items = excluded.items,
       note = excluded.note, discount = excluded.discount`,
    quote.id, quote.typeId, quote.typeName, quote.iconKey, quote.client, quote.phone, quote.pdfHeading,
    JSON.stringify(quote.events), JSON.stringify(quote.items), quote.note, quote.discount, quote.createdAt));
}

export function copyQuote(db: Db, id: string) {
  return write(db, async () => {
    const copy = newId();
    await db.runAsync(
      `INSERT INTO quotes (id, type_id, type_name, icon_key, client, phone, pdf_heading, events, items, note, discount,
                           status, created_at)
       SELECT ?, type_id, type_name, icon_key, client, phone, pdf_heading, events, items, note, discount, 'draft', ?
       FROM quotes WHERE id = ?`, copy, new Date().toISOString(), id);
    return copy;
  });
}

/** An accepted quote stays accepted. */
export const setQuotesSent = (db: Db, ids: string[], sent: boolean) =>
  forEach(db, ids, `UPDATE quotes SET status = ? WHERE status <> 'accepted' AND id = ?`, sent ? 'sent' : 'draft');

export const deleteQuote = (db: Db, id: string) =>
  write(db, () => db.runAsync('DELETE FROM quotes WHERE id = ?', id));

// ---------- Settings ----------

export function changeSettingList(db: Db, key: 'roles' | 'extra_fields', change: (list: string[]) => string[]) {
  return write(db, async () => {
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
    const list = change(row ? JSON.parse(row.value) : []).map((name) => name.trim());
    if (list.some((name) => !name)) throw new Error('Type a name first.');
    const repeated = list.find((name, i) => list.findIndex((other) => sameName(other, name)) !== i);
    if (repeated) throw new Error(`${repeated} is already there.`);
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, JSON.stringify(list));
  });
}

export const setLastBackup = (db: Db, date: string) =>
  write(db, () => db.runAsync(`INSERT OR REPLACE INTO settings (key, value) VALUES ('last_backup', ?)`,
    JSON.stringify(date)));
