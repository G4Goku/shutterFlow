import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { makeBackup, readBackup } from '../src/data/backup';
import {
  ALL_CREW_EVENTS, ALL_CREW_ITEMS, CREW_ITEMS_FOR_WORK, CREW_OWED, CREW_PAY_FOR_WORK, leftToPay,
} from '../src/data/crewPay';
import { openStorage, SCHEMA_V1, SCHEMA_V2, SCHEMA_V3 } from '../src/data/db';
import * as repo from '../src/data/repository';
import { compareBackup, restoreBackup } from '../src/data/restore';
import * as rows from '../src/data/rows';
import { balanceDue, bookedOn } from '../src/data/totals';
import { openPhone } from './phone.ts';

async function fresh() {
  const db = openPhone();
  await openStorage(db);
  return db;
}

const count = async (db: any, table: string) => (await db.getFirstAsync(`SELECT COUNT(*) AS n FROM ${table}`)).n;

async function wedding(db: any) {
  const workId = await repo.addWork(db, {
    typeId: 'wedding', typeName: 'Wedding', iconKey: 'rings', client: ' Anu & Rahul ', phone: '', budget: 120000,
    extraValues: { 'Referred by': 'Neha' },
    events: [
      { name: 'Wedding eve', date: '2027-01-09', place: 'Aluva' },
      { name: 'Save the date', date: '2026-12-12', place: 'Fort Kochi' },
    ],
    items: ['Wedding album', 'Wedding film'],
  });
  const events = await db.getAllAsync(rows.EVENTS_FOR_WORK, workId);
  return { workId, saveTheDate: events[0].id as string, eve: events[1].id as string };
}

async function summary(db: any, workId: string) {
  return (await db.getAllAsync(rows.WORK_SUMMARIES)).find((row: any) => row.id === workId);
}

test('opening again keeps the data and does not repeat the starting types', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'shutterflow-'));
  const first = openPhone(join(folder, 'a.db'));
  await openStorage(first);
  await repo.addWorkType(first, 'House warming', ['Ceremony']);
  first.close();
  const second = openPhone(join(folder, 'a.db'));
  await openStorage(second);
  const types = (await second.getAllAsync(rows.WORK_TYPES)).map(rows.toWorkType);
  second.close();
  rmSync(folder, { recursive: true });
  assert.deepEqual(types.map((type: any) => type.name),
    ['Wedding', 'Baptism', 'Baby shower', 'Birthday', 'Engagement', 'House warming']);
  assert.equal(types[5].events[0].name, 'Ceremony');
});

test('work types refuse empty and repeated names', async () => {
  const db = await fresh();
  await assert.rejects(repo.addWorkType(db, '  ', []), /name first/);
  await assert.rejects(repo.addWorkType(db, 'wedding', []), /already there/);
  await assert.rejects(repo.changeTypeEvents(db, 'baptism', (l) => [...l, repo.newEvent('reception ')]), /already there/);
  await assert.rejects(repo.changeTypeItems(db, 'baptism', (l) => [...l, '']), /name first/);
  await repo.changeTypeEvents(db, 'baptism', (l) => l.map((e) => ({ ...e, price: 500 })));
  const type = rows.toWorkType((await db.getAllAsync(rows.WORK_TYPES))[1]);
  assert.deepEqual(type.events.map((e) => e.price), [500, 500, 500]);
});

test('money on a work: 45,000 due, and a person with 4,000 and 5,000 paid 3,000 has 6,000 left', async () => {
  const db = await fresh();
  const { workId, saveTheDate, eve } = await wedding(db);
  await repo.addPayment(db, workId, { name: 'Advance', amount: 40000, date: '2026-12-01', method: 'UPI' });
  await repo.addPayment(db, workId, { name: 'Second', amount: 35000, date: '2026-12-19', method: 'Cash' });
  const pay = [{ eventId: saveTheDate, pay: 4000 }, { eventId: eve, pay: 5000 }];
  const crewId = await repo.addCrew(db, workId, { name: 'Sajan', phone: '', role: 'Video', pay, items: [] });
  await repo.addPayout(db, crewId, 3000, '2026-12-20');

  const work = await summary(db, workId);
  assert.equal(work.client, 'Anu & Rahul');
  assert.equal(work.budget - work.received, 45000);
  assert.equal(work.crew_to_pay, 6000);

  await assert.rejects(repo.addPayout(db, crewId, 6001, '2026-12-21'), /more than what is left/);
  await assert.rejects(repo.addPayout(db, crewId, 0, '2026-12-21'), /above 0/);
  await assert.rejects(
    repo.updateCrew(db, crewId, { role: 'Assistant', pay: [{ eventId: eve, pay: 2999 }], items: [] }), /already paid/);
  const [person] = await db.getAllAsync(CREW_PAY_FOR_WORK, workId);
  assert.deepEqual([person.role, person.agreed, person.paid], ['Video', 9000, 3000], 'a refused edit changes nothing');

  await repo.addPayout(db, crewId, 6000, '2026-12-22');
  assert.equal((await summary(db, workId)).crew_to_pay, 0);
});

test('a saved person is used again, once in each work', async () => {
  const db = await fresh();
  const { workId, eve } = await wedding(db);
  const crew = { name: 'Sajan', phone: '99', role: 'Video', pay: [{ eventId: eve, pay: 1 }], items: [] };
  await repo.addCrew(db, workId, crew);
  await assert.rejects(repo.addCrew(db, workId, { ...crew, name: ' sajan' }), /already added/);
  const other = await wedding(db);
  await repo.addCrew(db, other.workId, { ...crew, phone: '', pay: [{ eventId: other.eve, pay: 1 }] });
  const people = await db.getAllAsync(rows.PEOPLE);
  assert.equal(people.length, 1);
  assert.equal(people[0].phone, '99', 'an empty phone does not wipe the saved one');
  await assert.rejects(repo.deletePerson(db, people[0].id), /Still part of/);
});

test('deleting an event removes its crew pay, deleting a work keeps people and the quote', async () => {
  const db = await fresh();
  const type = rows.toWorkType((await db.getAllAsync(rows.WORK_TYPES))[0]);
  const quote = {
    id: 'q1', ...rows.quoteFromType(type), client: 'Anu', phone: null, discount: 0,
    status: 'draft' as const, createdAt: '2026-12-29T00:00:00.000Z', workId: null,
  };
  await repo.saveQuote(db, quote);
  const { workId, eve, saveTheDate } = await wedding(db);
  await db.runAsync(`UPDATE quotes SET work_id = ?, status = 'accepted' WHERE id = 'q1'`, workId);
  await repo.saveQuote(db, { ...quote, client: 'Anu R' });
  let saved = await db.getFirstAsync(rows.QUOTE, 'q1');
  assert.deepEqual([saved.client, saved.status, saved.work_id], ['Anu R', 'accepted', workId]);

  const crewId = await repo.addCrew(db, workId,
    { name: 'Sajan', phone: '', role: 'Video', pay: [{ eventId: eve, pay: 5000 }, { eventId: saveTheDate, pay: 4000 }], items: [] });
  await repo.addPayout(db, crewId, 1000, '2026-12-20');
  assert.deepEqual(await repo.peopleOnEvent(db, eve), ['Sajan']);
  await repo.deleteEvent(db, eve);
  assert.equal((await db.getAllAsync(CREW_PAY_FOR_WORK, workId))[0].agreed, 4000);

  await repo.addExpense(db, workId, { category: 'Food', note: '', amount: 500, date: '2026-12-12' });
  await repo.deleteWork(db, workId);
  for (const table of ['events', 'payments', 'expenses', 'crew_work', 'crew_events', 'payouts', 'items']) {
    assert.equal(await count(db, table), 0, table);
  }
  assert.equal(await count(db, 'people'), 1);
  saved = await db.getFirstAsync(rows.QUOTE, 'q1');
  assert.equal(saved.work_id, null);
});

test('writes started together do not get in each other\'s way', async () => {
  const db = await fresh();
  await Promise.allSettled([
    repo.changeSettingList(db, 'roles', (l) => [...l, 'Drone']),
    repo.changeSettingList(db, 'roles', (l) => [...l, 'video']),
    repo.changeSettingList(db, 'roles', (l) => [...l, 'Editor']),
  ]);
  const row = await db.getFirstAsync(`SELECT value FROM settings WHERE key = 'roles'`);
  assert.deepEqual(JSON.parse(row.value), ['Second camera', 'Video', 'Assistant', 'Album design', 'Photo editing', 'Video editing', 'Drone', 'Editor']);
});

test('backup: everything comes back on a new phone, and a broken file changes nothing', async () => {
  const old = await fresh();
  const { workId, eve } = await wedding(old);
  const crewId = await repo.addCrew(old, workId, { name: 'Sajan', phone: '', role: 'Video', pay: [{ eventId: eve, pay: 5000 }], items: [] });
  await repo.addPayout(old, crewId, 1000, '2026-12-20');
  await repo.addPayment(old, workId, { name: 'Advance', amount: 40000, date: '2026-12-01', method: 'UPI' });
  await repo.addExpense(old, workId, { category: 'Travel', note: ' Petrol ', amount: 2500, date: '2026-12-12' });
  const text = await makeBackup(old);

  const phone = await fresh();
  await restoreBackup(phone, readBackup(text));
  assert.deepEqual(await phone.getAllAsync(rows.WORK_SUMMARIES), await old.getAllAsync(rows.WORK_SUMMARIES));
  assert.deepEqual(JSON.parse(await makeBackup(phone)).tables, JSON.parse(text).tables);

  const bad = (change: (data: any) => void) => {
    const data = JSON.parse(text);
    change(data);
    return JSON.stringify(data);
  };
  assert.throws(() => readBackup(text.slice(0, -40)), /not a ZF ADMIN/);
  assert.throws(() => readBackup('{}'), /not a ZF ADMIN/);
  assert.throws(() => readBackup(bad((d) => { delete d.tables.payments; })), /payments is missing/);
  assert.throws(() => readBackup(bad((d) => { d.tables.payments[0].amount = '40000'; })), /payments, amount/);
  assert.throws(() => readBackup(bad((d) => { d.tables.works = []; })), /without its works/);
  assert.throws(() => readBackup(bad((d) => { d.tables.work_types[0].events = '[{"name":1}]'; })), /work_types, events/);
  assert.throws(() => readBackup(bad((d) => { d.version = 99; })), /newer/);

  assert.throws(() => readBackup(bad((d) => { delete d.tables.expenses; })), /expenses is missing/);

  // A file from the first version of the app has no expenses.
  const first = await fresh();
  await restoreBackup(first, readBackup(bad((d) => { d.version = 1; delete d.tables.expenses; })));
  assert.equal(await count(first, 'expenses'), 0);
  assert.equal(await count(first, 'payments'), 1);

  const before = await makeBackup(phone);
  const twice = readBackup(text);
  // The new work is fine, but the quote cannot be saved. Neither is added.
  twice.tables.works.push({ ...twice.tables.works[0], id: 'new' });
  twice.tables.quotes.push({ id: 'q', type_id: 'x', type_name: null, icon_key: 'x' });
  await assert.rejects(restoreBackup(phone, twice));
  assert.deepEqual(JSON.parse(await makeBackup(phone)).tables, JSON.parse(before).tables);
});

test('updating the first installed app keeps its data and adds expenses', async () => {
  const db = openPhone();
  await db.execAsync(`${SCHEMA_V1} ${SCHEMA_V2} PRAGMA user_version = 2; PRAGMA foreign_keys = ON;`);
  const { workId } = await wedding(db);
  await openStorage(db);
  await openStorage(db);
  assert.equal((await summary(db, workId)).client, 'Anu & Rahul');
  await repo.addExpense(db, workId, { category: 'Travel', note: ' Petrol ', amount: 2500, date: '2026-12-12' });
  const [expense] = await db.getAllAsync(rows.EXPENSES_FOR_WORK, workId);
  assert.deepEqual([expense.note, expense.amount], ['Petrol', 2500]);
  await repo.updateExpense(db, expense.id, { ...expense, amount: 3000 });
  assert.equal((await db.getAllAsync(rows.EXPENSES_FOR_WORK, workId))[0].amount, 3000);
  await repo.deleteExpense(db, expense.id);
  assert.equal(await count(db, 'expenses'), 0);
});

/** Two works with money due on both sides. Sajan is in both, Riya is paid too much in the second. */
async function twoWorks(db: any) {
  const first = await wedding(db);
  const second = await wedding(db);
  await repo.updateWork(db, second.workId, { client: 'Neha', phone: '98470', budget: 50000, notes: '', extraValues: {} });
  await repo.addPayment(db, first.workId, { name: 'Advance', amount: 40000, date: '2026-12-01', method: 'UPI' });
  const add = (work: typeof first, name: string, pay: number) =>
    repo.addCrew(db, work.workId, { name, phone: '', role: 'Video', pay: [{ eventId: work.eve, pay }], items: [] });
  const sajan = await add(first, 'Sajan', 9000);
  const sajanToo = await add(second, 'Sajan', 4000);
  const riya = await add(second, 'Riya', 5000);
  await repo.addPayout(db, sajan, 3000, '2026-12-20');
  await repo.addPayout(db, riya, 5000, '2026-12-20');
  await db.runAsync('UPDATE crew_events SET pay = 4000 WHERE crew_work_id = ?', riya);
  return { first, second, sajan, sajanToo, riya };
}

const homeTotals = async (db: any) => {
  const works = await db.getAllAsync(rows.WORK_SUMMARIES);
  return {
    clients: works.reduce((sum: number, work: any) => sum + balanceDue(work.budget, work.received), 0),
    crew: works.reduce((sum: number, work: any) => sum + work.crew_to_pay, 0),
  };
};

test('the crew breakdown adds up to the amount on Home, and shows only who is owed', async () => {
  const db = await fresh();
  const { sajan, sajanToo } = await twoWorks(db);
  const owed = await db.getAllAsync(CREW_OWED);
  assert.deepEqual(owed.map((row: any) => [row.id, row.name, row.client, leftToPay(row)]),
    [[sajan, 'Sajan', 'Anu & Rahul', 6000], [sajanToo, 'Sajan', 'Neha', 4000]]);
  assert.deepEqual(await homeTotals(db), { clients: 130000, crew: 10000 });
  const lines = (await db.getAllAsync(ALL_CREW_EVENTS)).filter((line: any) => line.crew_work_id === sajan);
  assert.deepEqual(lines.map((line: any) => [line.name, line.pay]), [['Wedding eve', 9000]]);
});

test('settling pays what is left, once, and nobody who is owed nothing', async () => {
  const db = await fresh();
  const { first, second, sajan, sajanToo, riya } = await twoWorks(db);

  await repo.settleCrew(db, [sajan], '2026-12-30');
  assert.deepEqual(await homeTotals(db), { clients: 130000, crew: 4000 });
  // Two quick taps.
  await Promise.all([1, 2].map(() => repo.settleCrew(db, [sajan, sajanToo, riya, 'gone'], '2026-12-30')));
  assert.equal(await count(db, 'payouts'), 4);
  assert.deepEqual((await db.getAllAsync(CREW_OWED)), []);

  await repo.settleWorks(db, [second.workId], '2026-12-30', 'Cash');
  assert.deepEqual(await homeTotals(db), { clients: 80000, crew: 0 });
  await Promise.all([1, 2].map(() => repo.settleWorks(db, [first.workId, second.workId, 'gone'], '2026-12-30', 'Bank')));
  assert.deepEqual(await homeTotals(db), { clients: 0, crew: 0 });
  const paid = await db.getAllAsync(rows.PAYMENTS_FOR_WORK, first.workId);
  assert.deepEqual(paid.map((p: any) => [p.name, p.amount, p.date, p.method]),
    [['Advance', 40000, '2026-12-01', 'UPI'], ['Balance', 80000, '2026-12-30', 'Bank']]);
});

test('selected rows change together: all of them, or none', async () => {
  const db = await fresh();
  const { first, second, sajan, sajanToo } = await twoWorks(db);
  const both = [first.workId, second.workId];
  const eventIds = [first.eve, first.saveTheDate];

  await repo.setWorksFinished(db, both, true);
  assert.equal((await db.getAllAsync('SELECT id FROM works WHERE is_finished = 1')).length, 2);
  await repo.setWorksFinished(db, [first.workId], false);
  assert.equal((await summary(db, first.workId)).is_finished, 0);
  await repo.setEventsDone(db, eventIds, true);
  assert.equal((await summary(db, first.workId)).events_done, 2);
  await repo.setEventsDone(db, eventIds, false);

  const items = await db.getAllAsync(rows.ITEMS_FOR_WORK, first.workId);
  await db.runAsync(`UPDATE items SET delivered_on = '2026-11-01' WHERE id = ?`, items[0].id);
  await repo.setItemsDelivered(db, items.map((item: any) => item.id), true);
  const delivered = await db.getAllAsync(rows.ITEMS_FOR_WORK, first.workId);
  assert.equal(delivered[0].delivered_on, '2026-11-01', 'the first date stays');
  assert.ok(delivered[1].delivered_on);
  await repo.setItemsDelivered(db, items.map((item: any) => item.id), false);
  assert.equal((await db.getAllAsync('SELECT id FROM items WHERE delivered_on IS NOT NULL')).length, 0);

  // The second delete fails, so the first one is undone.
  await db.execAsync(`CREATE TRIGGER stop BEFORE DELETE ON works WHEN OLD.id = '${second.workId}' BEGIN SELECT RAISE(ABORT, 'no'); END;`);
  await assert.rejects(repo.deleteRows(db, 'works', both));
  assert.equal(await count(db, 'works'), 2);
  assert.equal(await count(db, 'crew_work'), 3);
  await db.execAsync('DROP TRIGGER stop');

  await repo.deleteRows(db, 'crew_work', [sajan, sajanToo]);
  assert.equal(await count(db, 'payouts'), 1);
  await repo.deleteRows(db, 'works', both);
  for (const table of ['works', 'events', 'payments', 'crew_work', 'crew_events', 'payouts', 'items']) {
    assert.equal(await count(db, table), 0, table);
  }
  assert.equal(await count(db, 'people'), 2);
});

test('marking many quotes leaves accepted ones alone', async () => {
  const db = await fresh();
  const type = rows.toWorkType((await db.getAllAsync(rows.WORK_TYPES))[0]);
  for (const id of ['a', 'b', 'c']) {
    await repo.saveQuote(db, {
      id, ...rows.quoteFromType(type), client: id, phone: null, discount: 0, status: 'draft',
      createdAt: '2026-12-29T00:00:00.000Z', workId: null,
    });
  }
  await db.runAsync(`UPDATE quotes SET status = 'accepted' WHERE id = 'b'`);
  const statuses = async () => (await db.getAllAsync('SELECT status FROM quotes ORDER BY id')).map((row: any) => row.status);
  await repo.setQuotesSent(db, ['a', 'b', 'c'], true);
  assert.deepEqual(await statuses(), ['sent', 'accepted', 'sent']);
  await repo.setQuotesSent(db, ['a', 'b'], false);
  assert.deepEqual(await statuses(), ['draft', 'accepted', 'sent']);
  await repo.deleteRows(db, 'quotes', ['a', 'b']);
  assert.deepEqual(await statuses(), ['sent']);
});

test('a day is booked only by an open event of another work', async () => {
  const db = await fresh();
  const first = await wedding(db);
  const second = await wedding(db);
  const say = async (date: string, except?: string) => bookedOn(await db.getAllAsync(rows.OPEN_EVENTS), date, except);
  assert.equal(await say('2027-01-10'), undefined);
  assert.equal(await say(''), undefined);
  assert.equal(await say('2027-01-09'), 'You already have Wedding eve, Anu & Rahul on this day, and 1 more.');
  assert.equal(await say('2027-01-09', first.workId), 'You already have Wedding eve, Anu & Rahul on this day.');
  await repo.setEventsDone(db, [second.eve], true);
  assert.equal(await say('2027-01-09', first.workId), undefined);
  await repo.setWorksFinished(db, [first.workId], true);
  assert.equal(await say('2027-01-09'), undefined);
});

test('works carry the names and places of their events for the search', async () => {
  const db = await fresh();
  const { workId } = await wedding(db);
  const { event_text: text } = await summary(db, workId);
  assert.ok(rows.matches(text, 'aluva') && rows.matches(text, 'fort save'));
  assert.ok(!rows.matches(text, 'munnar'));
});

test('people at events, people who only deliver, and people who do both', async () => {
  const db = await fresh();
  const { workId, eve } = await wedding(db);
  const [album, film] = (await db.getAllAsync(rows.ITEMS_FOR_WORK, workId)).map((item: any) => item.id);
  const add = (name: string, role: string, pay: any[], items: any[]) => repo.addCrew(db, workId, { name, phone: '', role, pay, items });
  await add('Ravi', 'Camera', [{ eventId: eve, pay: 5000 }], []);
  const meera = await add('Meera', 'Album design', [], [{ itemId: album, pay: 8000 }]);
  const sajan = await add('Sajan', 'Video, Video editing', [{ eventId: eve, pay: 6000 }], [{ itemId: film, pay: 7000 }, { itemId: album, pay: 0 }]);
  await assert.rejects(add('Nobody', 'Camera', [], []), /event they work or an item/);

  const agreed = async () => Object.fromEntries((await db.getAllAsync(CREW_PAY_FOR_WORK, workId)).map((row: any) => [row.name, row.agreed]));
  assert.deepEqual(await agreed(), { Meera: 8000, Ravi: 5000, Sajan: 13000 });
  assert.deepEqual(await homeTotals(db), { clients: 120000, crew: 26000 });
  assert.equal((await db.getAllAsync(CREW_OWED)).reduce((sum: number, row: any) => sum + leftToPay(row), 0), 26000);
  assert.deepEqual((await db.getAllAsync(CREW_ITEMS_FOR_WORK, workId)).map((row: any) => [row.name, row.person, row.pay]),
    [['Wedding album', 'Meera', 8000], ['Wedding album', 'Sajan', 0], ['Wedding film', 'Sajan', 7000]]);

  // Part payments and settling take in the pay for items.
  await assert.rejects(repo.addPayout(db, meera, 8001, '2027-01-02'), /more than what is left/);
  await repo.addPayout(db, meera, 3000, '2027-01-02');
  await assert.rejects(repo.updateCrew(db, meera, { role: 'Album design', pay: [], items: [{ itemId: album, pay: 2000 }] }), /already paid/);
  assert.deepEqual(await agreed(), { Meera: 8000, Ravi: 5000, Sajan: 13000 });
  await repo.settleCrew(db, [meera, sajan], '2027-01-03');
  assert.deepEqual(await homeTotals(db), { clients: 120000, crew: 5000 });

  // A backup brings them back. One without them must be from before they existed.
  const text = await makeBackup(db);
  const phone = await fresh();
  await restoreBackup(phone, readBackup(text));
  assert.deepEqual(await phone.getAllAsync(ALL_CREW_ITEMS), await db.getAllAsync(ALL_CREW_ITEMS));
  const without = (version: number) => {
    const data = JSON.parse(text);
    delete data.tables.crew_items;
    return JSON.stringify({ ...data, version });
  };
  assert.throws(() => readBackup(without(3)), /crew_items is missing/);
  const older = await fresh();
  await restoreBackup(older, readBackup(without(2)));
  assert.equal(await count(older, 'crew_items'), 0);
  assert.equal(await count(older, 'crew_work'), 3);

  await repo.deleteItem(db, film);
  assert.deepEqual(await agreed(), { Meera: 8000, Ravi: 5000, Sajan: 6000 });
  assert.equal(await count(db, 'crew_work'), 3);
  await repo.deleteWork(db, workId);
  assert.equal(await count(db, 'crew_items'), 0);
});

test('updating version 3 keeps the crew and the roles, and adds the delivery roles once', async () => {
  const db = openPhone();
  await db.execAsync(`${SCHEMA_V1} ${SCHEMA_V2} ${SCHEMA_V3} PRAGMA user_version = 3; PRAGMA foreign_keys = ON;
    INSERT INTO settings VALUES ('roles', '["Camera", "video editing"]');`);
  const { workId, eve } = await wedding(db);
  await db.execAsync(`INSERT INTO people VALUES ('p', 'Ravi', NULL, 'Camera'); INSERT INTO crew_work VALUES ('c', '${workId}', 'p', 'Camera');
    INSERT INTO crew_events VALUES ('c', '${eve}', 5000);`);
  await openStorage(db);
  await openStorage(db);
  const roles = await db.getFirstAsync(`SELECT value FROM settings WHERE key = 'roles'`);
  assert.deepEqual(JSON.parse(roles.value), ['Camera', 'video editing', 'Album design', 'Photo editing']);
  const [ravi] = await db.getAllAsync(CREW_PAY_FOR_WORK, workId);
  assert.deepEqual([ravi.role, ravi.agreed, ravi.paid], ['Camera', 5000, 0]);
  assert.deepEqual(rows.rolesOf('Video, Album design', []), ['Video', 'Album design']);
  assert.deepEqual(rows.rolesOf('Photo, film', ['Photo, film']), ['Photo, film']);
  assert.deepEqual(rows.rolesOf('', []), []);
});

const quote = (id: string, client: string) => ({
  id, typeId: 'wedding', typeName: 'Wedding', iconKey: 'rings', client, phone: null, pdfHeading: 'Bride side',
  events: [], items: [], note: '', discount: 0, status: 'draft' as const, createdAt: '2026-12-01T00:00:00.000Z', workId: null,
});
const clients = async (db: any) => (await db.getAllAsync('SELECT client FROM works ORDER BY client')).map((row: any) => row.client);
const tablesOf = async (db: any) => JSON.parse(await makeBackup(db)).tables;

test('restore adds the works and quotes of the file, keeps those in the app, and adds nothing twice', async () => {
  const old = await fresh();
  const { workId, eve } = await wedding(old);
  const crew = await repo.addCrew(old, workId, { name: 'Sajan', phone: '98470', role: 'Video', pay: [{ eventId: eve, pay: 5000 }], items: [] });
  await repo.addPayout(old, crew, 1000, '2026-12-20');
  await repo.saveQuote(old, quote('q1', 'Asha'));
  const extraType = await repo.addWorkType(old, 'House warming', ['Ceremony']);
  const warming = await repo.addWork(old, {
    typeId: extraType, typeName: 'House warming', iconKey: 'camera', client: 'Binu', phone: '', budget: 9000, extraValues: {}, events: [], items: [],
  });
  const file = readBackup(await makeBackup(old));

  // The other phone has its own work, quote, type with the same name, and its own Sajan.
  const phone = await fresh();
  const own = await wedding(phone);
  await repo.updateWork(phone, own.workId, { client: 'Neha', phone: '', budget: 50000, notes: '', extraValues: {} });
  await repo.addCrew(phone, own.workId, { name: 'sajan', phone: '', role: 'Video', pay: [{ eventId: own.eve, pay: 4000 }], items: [] });
  await repo.saveQuote(phone, quote('q2', 'Devi'));
  const sameType = await repo.addWorkType(phone, 'house warming', ['Ceremony']);
  const neha = await summary(phone, own.workId);

  const look = await compareBackup(phone, file);
  assert.deepEqual([look.isNew, look.added, look.already, look.different, look.hasChanges],
    [false, { works: 2, quotes: 1 }, { works: 0, quotes: 0 }, [], true]);
  assert.deepEqual(await clients(phone), ['Neha']);
  await restoreBackup(phone, file);
  assert.deepEqual(await clients(phone), ['Anu & Rahul', 'Binu', 'Neha']);
  assert.deepEqual(await summary(phone, own.workId), neha);
  assert.deepEqual(await summary(phone, workId), await summary(old, workId));
  assert.equal(await count(phone, 'quotes'), 2);
  assert.equal(await count(phone, 'people'), 1);
  assert.equal((await phone.getFirstAsync('SELECT phone FROM people')).phone, '98470');
  assert.equal(await count(phone, 'work_types'), 6);
  assert.equal((await phone.getFirstAsync('SELECT type_id FROM works WHERE id = ?', warming)).type_id, sameType);

  // The same file again changes nothing.
  const before = await tablesOf(phone);
  const again = await compareBackup(phone, file);
  assert.deepEqual([again.added, again.already, again.hasChanges], [{ works: 0, quotes: 0 }, { works: 2, quotes: 1 }, false]);
  await restoreBackup(phone, file, true);
  assert.deepEqual(await tablesOf(phone), before);
});

test('restore asks about a work that is not the same on both sides, and keeps one side whole', async () => {
  const db = await fresh();
  const { workId, eve } = await wedding(db);
  await repo.addCrew(db, workId, { name: 'Sajan', phone: '', role: 'Video', pay: [{ eventId: eve, pay: 5000 }], items: [] });
  await repo.addPayment(db, workId, { name: 'Advance', amount: 40000, date: '2026-12-01', method: 'UPI' });
  await repo.saveQuote(db, quote('q1', 'Asha'));
  const file = readBackup(await makeBackup(db));
  const saved = await tablesOf(db);

  await repo.addPayment(db, workId, { name: 'Second', amount: 10000, date: '2026-12-20', method: 'Cash' });
  await repo.deleteEvent(db, eve);
  // The quote became a work after the backup. The older draft must not undo that.
  const made = await repo.addWork(db, {
    typeId: 'wedding', typeName: 'Wedding', iconKey: 'rings', client: 'Asha', phone: '', budget: 1000, extraValues: {}, events: [], items: [], quoteId: 'q1',
  });
  const changed = await tablesOf(db);
  assert.deepEqual((await compareBackup(db, file)).different, ['Anu & Rahul']);
  await restoreBackup(db, file);
  assert.deepEqual(await tablesOf(db), changed);

  await restoreBackup(db, file, true);
  const now = await tablesOf(db);
  for (const table of ['events', 'payments', 'crew_work', 'crew_events']) assert.deepEqual(now[table], saved[table], table);
  assert.deepEqual(await clients(db), ['Anu & Rahul', 'Asha']);
  const q = await db.getFirstAsync('SELECT status, work_id FROM quotes');
  assert.deepEqual([q.status, q.work_id], ['accepted', made]);

  // Deleted after the backup: it comes back, once, and the quote of the app is linked to what is there.
  await repo.deleteWork(db, workId);
  await restoreBackup(db, file);
  assert.deepEqual(await clients(db), ['Anu & Rahul', 'Asha']);
  assert.equal((await compareBackup(db, file)).hasChanges, false);
});

test('restore takes changed starting types into an app that did not change them, and asks otherwise', async () => {
  const old = await fresh();
  await repo.changeTypeItems(old, 'wedding', (list) => [...list, 'Frame']);
  const file = readBackup(await makeBackup(old));
  const items = async (db: any) => JSON.parse((await db.getFirstAsync(`SELECT items FROM work_types WHERE id = 'wedding'`)).items);

  const phone = await fresh();
  await wedding(phone);
  assert.deepEqual((await compareBackup(phone, file)).different, []);
  await restoreBackup(phone, file);
  assert.ok((await items(phone)).includes('Frame'));

  const other = await fresh();
  await repo.changeTypeItems(other, 'wedding', () => ['Mug']);
  assert.deepEqual((await compareBackup(other, file)).different, ['Wedding type']);
  await restoreBackup(other, file);
  assert.deepEqual(await items(other), ['Mug']);
  await restoreBackup(other, file, true);
  assert.ok((await items(other)).includes('Frame'));
  // A file with the starting types does not undo prices that were set.
  await restoreBackup(other, readBackup(await makeBackup(await fresh())), true);
  assert.ok((await items(other)).includes('Frame'));
  assert.equal(await count(other, 'work_types'), 5);
});
