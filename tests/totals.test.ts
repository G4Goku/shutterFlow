import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isIsoDate, longDate, showDate, whenIs } from '../src/data/dates';
import { matches, splitList } from '../src/data/rows';
import {
  balanceDue, crewAgreed, crewPaid, crewToPay, expensesTotal, nextEvent, paidPart, received, rupees, toAmount, yourShare,
} from '../src/data/totals';
import { quoteTotal } from '../src/quote/types';

test('the example in the plan: 1,20,000 with 40,000 and 35,000 received', () => {
  const got = received([{ amount: 40000 }, { amount: 35000 }]);
  assert.equal(got, 75000);
  assert.equal(balanceDue(120000, got), 45000);
  assert.equal(paidPart(120000, got), 0.625);
});

test('due never goes below 0 and the ring never passes full', () => {
  assert.equal(balanceDue(1000, 1500), 0);
  assert.equal(paidPart(1000, 1500), 1);
  assert.equal(paidPart(0, 500), 0);
});

test('crew to pay is worked out for each person', () => {
  const crew = [{ agreed: 9000, paid: 3000 }, { agreed: 4000, paid: 5000 }];
  assert.equal(crewAgreed(crew), 13000);
  assert.equal(crewPaid(crew), 8000);
  assert.equal(crewToPay(crew), 6000);
  assert.equal(yourShare(10000, 13000, 0), -3000);
  assert.equal(yourShare(120000, 30000, expensesTotal([{ amount: 2500 }, { amount: 800 }])), 86700);
});

test('next event is the earliest one from today that is not done', () => {
  const event = (date: string, is_done = 0) => ({ date, is_done });
  const events = [event('2027-01-11'), event('2026-12-01'), event('2027-01-05', 1), event('2027-01-09')];
  assert.equal(nextEvent(events, '2026-12-30')?.date, '2027-01-09');
  assert.equal(nextEvent(events, '2027-01-11')?.date, '2027-01-11');
  assert.equal(nextEvent(events, '2028-01-01'), undefined);
});

test('quote total counts what is on, minus the discount, never below 0', () => {
  const row = (price: number, isOn: boolean) => ({ name: 'x', price, isOn, crewLines: [] });
  const quote = { events: [row(10000, true), row(5000, false)], items: [row(2000, true)], discount: 1500 };
  assert.equal(quoteTotal(quote), 10500);
  assert.equal(quoteTotal({ ...quote, discount: 99999 }), 0);
});

test('search needs every word, in any order and any case', () => {
  const text = 'Anu & Rahul 98470 Wedding Fort Kochi';
  assert.ok(matches(text, ''));
  assert.ok(matches(text, '  kochi ANU '));
  assert.ok(matches(text, '9847'));
  assert.ok(!matches(text, 'anu baptism'));
});

test('money, dates and lists are shown and read the right way', () => {
  assert.equal(rupees(120000), '₹1,20,000');
  assert.equal(rupees(12345678), '₹1,23,45,678');
  assert.equal(rupees(-3000), '-₹3,000');
  assert.equal(rupees(0), '₹0');
  assert.equal(toAmount('₹1,20,000'), 120000);
  assert.equal(toAmount(''), 0);
  assert.equal(showDate('2027-01-09', '2026-12-30'), '9 Jan 2027');
  assert.equal(showDate('2026-01-09', '2026-12-30'), '9 Jan');
  assert.equal(isIsoDate('2027-02-30'), false);
  assert.deepEqual(splitList(' Haldi, , haldi,Party '), ['Haldi', 'Party']);
});

test('how far away the next event is', () => {
  assert.equal(whenIs('2026-12-31', '2026-12-31'), 'Today');
  assert.equal(whenIs('2027-01-01', '2026-12-31'), 'Tomorrow');
  assert.equal(whenIs('2027-01-09', '2026-12-31'), 'In 9 days');
  assert.equal(whenIs('2027-04-01', '2027-03-01'), 'In 31 days');
  assert.equal(longDate('2026-12-31'), 'Thursday, 31 Dec');
});
