/** What each person is to get for a work: pay for the events they worked and the items they deliver. */
export const CREW_AGREED = `
SELECT crew_work_id, SUM(pay) AS total
FROM (SELECT crew_work_id, pay FROM crew_events UNION ALL SELECT crew_work_id, pay FROM crew_items)
GROUP BY crew_work_id`;

export type CrewPay = {
  id: string;
  person_id: string;
  name: string;
  /** One or more, like "Video, Album design". */
  role: string;
  agreed: number;
  paid: number;
};

/**
 * One row per person for a work. "agreed" adds up the pay for every event they worked and item they deliver.
 * Use: useRows<CrewPay>(CREW_PAY_FOR_WORK, [workId])
 */
export const CREW_PAY_FOR_WORK = `
SELECT c.id, c.person_id, p.name, c.role,
  (SELECT COALESCE(SUM(pay), 0) FROM crew_events WHERE crew_work_id = c.id)
    + (SELECT COALESCE(SUM(pay), 0) FROM crew_items WHERE crew_work_id = c.id) AS agreed,
  (SELECT COALESCE(SUM(amount), 0) FROM payouts WHERE crew_work_id = c.id) AS paid
FROM crew_work c
JOIN people p ON p.id = c.person_id
WHERE c.work_id = ?
ORDER BY p.name
`;

export type CrewEventPay = { crew_work_id: string; event_id: string; name: string; date: string; pay: number };

/** Every event line for the crew of one work. Match to a person by crew_work_id. */
export const CREW_EVENTS_FOR_WORK = `
SELECT ce.crew_work_id, ce.event_id, e.name, e.date, ce.pay
FROM crew_events ce
JOIN events e ON e.id = ce.event_id
WHERE e.work_id = ?
ORDER BY e.date
`;

export type CrewItemPay = {
  crew_work_id: string; item_id: string; person: string; name: string; promised_on: string | null; delivered_on: string | null;
  pay: number;
};

/** The item lines of every work. */
export const ALL_CREW_ITEMS = `
SELECT ci.crew_work_id, ci.item_id, p.name AS person, i.name, i.promised_on, i.delivered_on, ci.pay
FROM crew_items ci
JOIN items i ON i.id = ci.item_id
JOIN crew_work c ON c.id = ci.crew_work_id
JOIN people p ON p.id = c.person_id
ORDER BY i.rowid, p.name
`;

/** Every item line for the crew of one work. */
export const CREW_ITEMS_FOR_WORK = ALL_CREW_ITEMS.replace('ORDER BY', 'WHERE i.work_id = ?\nORDER BY');

export type CrewOwed = CrewPay & { work_id: string; client: string; type_name: string };

/** Everyone who still has money to get, with one row for each work. */
export const CREW_OWED = `
WITH
  agreed AS (${CREW_AGREED}),
  paid AS (SELECT crew_work_id, SUM(amount) AS total FROM payouts GROUP BY crew_work_id)
SELECT c.id, c.work_id, c.person_id, p.name, c.role, w.client, w.type_name,
  agreed.total AS agreed, COALESCE(paid.total, 0) AS paid
FROM crew_work c
JOIN people p ON p.id = c.person_id
JOIN works w ON w.id = c.work_id
JOIN agreed ON agreed.crew_work_id = c.id
LEFT JOIN paid ON paid.crew_work_id = c.id
WHERE agreed.total > COALESCE(paid.total, 0)
ORDER BY p.name COLLATE NOCASE, p.id, w.created_at, w.rowid
`;

/** The event lines of every work. */
export const ALL_CREW_EVENTS = `
SELECT ce.crew_work_id, ce.event_id, e.name, e.date, ce.pay
FROM crew_events ce
JOIN events e ON e.id = ce.event_id
ORDER BY e.date
`;

export const leftToPay = (crew: Pick<CrewPay, 'agreed' | 'paid'>) =>
  Math.max(0, crew.agreed - crew.paid);
