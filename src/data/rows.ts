import type { QuoteEvent, QuoteItem, Quote } from '@/quote/types';

import { CREW_AGREED } from './crewPay';

/** Rows as they come out of the database, and the queries that more than one screen uses. */

export type WorkTypeRow = {
  id: string; name: string; icon_key: string; events: string; items: string; quote_items: string;
  pdf_heading: string; quote_note: string; sort_order: number;
};
export type WorkRow = {
  id: string; type_id: string; type_name: string; icon_key: string; client: string; phone: string | null;
  budget: number; extra_values: string; notes: string; is_finished: number; created_at: string;
};
export type EventRow = { id: string; work_id: string; name: string; date: string; place: string; is_done: number };
export type PaymentRow = { id: string; work_id: string; name: string; amount: number; date: string; method: string };
export type ExpenseRow = { id: string; work_id: string; category: string; note: string; amount: number; date: string };
export type PersonRow = { id: string; name: string; phone: string | null; role: string | null };
export type PayoutRow = { id: string; crew_work_id: string; amount: number; date: string };
export type ItemRow = {
  id: string; work_id: string; name: string; promised_on: string | null; delivered_on: string | null;
};
export type QuoteRow = {
  id: string; type_id: string; type_name: string; icon_key: string; client: string; phone: string | null;
  pdf_heading: string; events: string; items: string; note: string; discount: number;
  status: Quote['status']; created_at: string; work_id: string | null;
};

export type WorkType = {
  id: string; name: string; iconKey: string; events: QuoteEvent[]; items: string[]; quoteItems: QuoteItem[];
  pdfHeading: string; quoteNote: string;
};

export const METHODS = ['Cash', 'UPI', 'Bank'];
export const EXPENSE_TYPES = ['Travel', 'Food', 'Stay', 'Rent', 'Printing', 'Other'];

export const WORK_TYPES = 'SELECT * FROM work_types ORDER BY sort_order';
export const WORK = 'SELECT * FROM works WHERE id = ?';
export const EVENTS_FOR_WORK = 'SELECT * FROM events WHERE work_id = ? ORDER BY date, rowid';
export const ALL_EVENTS = 'SELECT * FROM events ORDER BY date, rowid';
export const PAYMENTS_FOR_WORK = 'SELECT * FROM payments WHERE work_id = ? ORDER BY date, rowid';
export const EXPENSES_FOR_WORK = 'SELECT * FROM expenses WHERE work_id = ? ORDER BY date, rowid';
export const ITEMS_FOR_WORK = 'SELECT * FROM items WHERE work_id = ? ORDER BY rowid';
export const PEOPLE = 'SELECT * FROM people ORDER BY name COLLATE NOCASE';
export const QUOTES = 'SELECT * FROM quotes ORDER BY created_at DESC, rowid DESC';
export const QUOTE = 'SELECT * FROM quotes WHERE id = ?';
export const PAYOUTS_FOR_WORK = `
SELECT p.* FROM payouts p JOIN crew_work c ON c.id = p.crew_work_id
WHERE c.work_id = ? ORDER BY p.date, p.rowid`;

export type WorkSummary = WorkRow & {
  received: number; crew_to_pay: number; events_done: number; events_total: number;
  /** Names and places of its events, for the search. */
  event_text: string;
};

/** One row for each work with the sums Home needs. Each table is added up once, so it stays fast with many works. */
export const WORK_SUMMARIES = `
WITH
  got AS (SELECT work_id, SUM(amount) AS total FROM payments GROUP BY work_id),
  agreed AS (${CREW_AGREED}),
  paid AS (SELECT crew_work_id, SUM(amount) AS total FROM payouts GROUP BY crew_work_id),
  crew AS (
    SELECT c.work_id, SUM(MAX(0, COALESCE(agreed.total, 0) - COALESCE(paid.total, 0))) AS total
    FROM crew_work c
    LEFT JOIN agreed ON agreed.crew_work_id = c.id
    LEFT JOIN paid ON paid.crew_work_id = c.id
    GROUP BY c.work_id),
  days AS (
    SELECT work_id, SUM(is_done) AS done, COUNT(*) AS total, GROUP_CONCAT(name || ' ' || place, ' ') AS text
    FROM events GROUP BY work_id)
SELECT w.*, COALESCE(got.total, 0) AS received, COALESCE(crew.total, 0) AS crew_to_pay,
  COALESCE(days.done, 0) AS events_done, COALESCE(days.total, 0) AS events_total,
  COALESCE(days.text, '') AS event_text
FROM works w
LEFT JOIN got ON got.work_id = w.id
LEFT JOIN crew ON crew.work_id = w.id
LEFT JOIN days ON days.work_id = w.id
ORDER BY w.is_finished, w.created_at DESC, w.rowid DESC`;

export type OpenEvent = EventRow & { client: string };
export const OPEN_EVENTS = `
SELECT e.*, w.client FROM events e JOIN works w ON w.id = e.work_id
WHERE e.is_done = 0 AND w.is_finished = 0 ORDER BY e.date, e.rowid`;

/** Every event with what the calendar shows of its work. */
export type DatedEvent = OpenEvent & Pick<WorkRow, 'icon_key' | 'is_finished'>;
export const DATED_EVENTS = `
SELECT e.*, w.client, w.icon_key, w.is_finished FROM events e JOIN works w ON w.id = e.work_id ORDER BY e.date, e.rowid`;

export const toWorkType = (row: WorkTypeRow): WorkType => ({
  id: row.id, name: row.name, iconKey: row.icon_key,
  events: JSON.parse(row.events), items: JSON.parse(row.items), quoteItems: JSON.parse(row.quote_items),
  pdfHeading: row.pdf_heading, quoteNote: row.quote_note,
});

export const toQuote = (row: QuoteRow): Quote => ({
  id: row.id, typeId: row.type_id, typeName: row.type_name, iconKey: row.icon_key,
  client: row.client, phone: row.phone, pdfHeading: row.pdf_heading,
  events: JSON.parse(row.events), items: JSON.parse(row.items), note: row.note, discount: row.discount,
  status: row.status, createdAt: row.created_at, workId: row.work_id,
});

/** Picking a type copies its events, items and prices, so later changes to the type leave the quote alone. */
export const quoteFromType = (type: WorkType): Pick<
  Quote, 'typeId' | 'typeName' | 'iconKey' | 'pdfHeading' | 'events' | 'items' | 'note'
> => ({
  typeId: type.id, typeName: type.name, iconKey: type.iconKey, pdfHeading: type.pdfHeading,
  events: type.events.map((event) => ({ ...event, crewLines: [...event.crewLines] })),
  items: type.quoteItems.map((item) => ({ ...item })),
  note: type.quoteNote,
});

/** "a, b , ,c" -> ["a", "b", "c"], without repeats. */
export function splitList(text: string) {
  const seen = new Set<string>();
  return text.split(',').map((part) => part.trim()).filter((part) => {
    const key = part.toLowerCase();
    if (!part || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** "Video, Album design" -> both roles. A saved role that has a comma in its own name stays whole. */
export const rolesOf = (text: string, known: string[]) => (known.includes(text) ? [text] : splitList(text));

/** True when every word of the search is somewhere in the text, in any order. */
export function matches(text: string, search: string) {
  const all = text.toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
