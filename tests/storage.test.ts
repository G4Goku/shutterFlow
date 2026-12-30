import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { makeBackup, readBackup, restoreBackup } from '../src/data/backup';
import { CREW_PAY_FOR_WORK } from '../src/data/crewPay';
import { openStorage, SCHEMA_V1, SCHEMA_V2 } from '../src/data/db';
import * as repo from '../src/data/repository';
import * as rows from '../src/data/rows';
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
  const crewId = await repo.addCrew(db, workId, { name: 'Sajan', phone: '', role: 'Video', pay });
  await repo.addPayout(db, crewId, 3000, '2026-12-20');

  const work = await summary(db, workId);
  assert.equal(work.client, 'Anu & Rahul');
  assert.equal(work.budget - work.received, 45000);
  assert.equal(work.crew_to_pay, 6000);

  await assert.rejects(repo.addPayout(db, crewId, 6001, '2026-12-21'), /more than what is left/);
  await assert.rejects(repo.addPayout(db, crewId, 0, '2026-12-21'), /above 0/);
  await assert.rejects(
    repo.updateCrew(db, crewId, { role: 'Assistant', pay: [{ eventId: eve, pay: 2999 }] }), /already paid/);
  const [person] = await db.getAllAsync(CREW_PAY_FOR_WORK, workId);
  assert.deepEqual([person.role, person.agreed, person.paid], ['Video', 9000, 3000], 'a refused edit changes nothing');

  await repo.addPayout(db, crewId, 6000, '2026-12-22');
  assert.equal((await summary(db, workId)).crew_to_pay, 0);
});

test('a saved person is used again, once in each work', async () => {
  const db = await fresh();
  const { workId, eve } = await wedding(db);
  const crew = { name: 'Sajan', phone: '99', role: 'Video', pay: [{ eventId: eve, pay: 1 }] };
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
    { name: 'Sajan', phone: '', role: 'Video', pay: [{ eventId: eve, pay: 5000 }, { eventId: saveTheDate, pay: 4000 }] });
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
  assert.deepEqual(JSON.parse(row.value), ['Second camera', 'Video', 'Assistant', 'Drone', 'Editor']);
});

test('backup: everything comes back on a new phone, and a broken file changes nothing', async () => {
  const old = await fresh();
  const { workId, eve } = await wedding(old);
  const crewId = await repo.addCrew(old, workId, { name: 'Sajan', phone: '', role: 'Video', pay: [{ eventId: eve, pay: 5000 }] });
  await repo.addPayout(old, crewId, 1000, '2026-12-20');
  await repo.addPayment(old, workId, { name: 'Advance', amount: 40000, date: '2026-12-01', method: 'UPI' });
  await repo.addExpense(old, workId, { category: 'Travel', note: ' Petrol ', amount: 2500, date: '2026-12-12' });
  const text = await makeBackup(old);

  const phone = await fresh();
  await wedding(phone);
  await restoreBackup(phone, readBackup(text));
  assert.deepEqual(await phone.getAllAsync(rows.WORK_SUMMARIES), await old.getAllAsync(rows.WORK_SUMMARIES));
  assert.deepEqual(JSON.parse(await makeBackup(phone)).tables, JSON.parse(text).tables);

  const bad = (change: (data: any) => void) => {
    const data = JSON.parse(text);
    change(data);
    return JSON.stringify(data);
  };
  assert.throws(() => readBackup(text.slice(0, -40)), /not a ShutterFlow/);
  assert.throws(() => readBackup('{}'), /not a ShutterFlow/);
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
  twice.tables.people.push(twice.tables.people[0]);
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
