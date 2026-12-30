export type CrewPay = {
  id: string;
  person_id: string;
  name: string;
  role: string;
  agreed: number;
  paid: number;
};

/**
 * One row per person for a work. "agreed" adds up the pay for every event they worked.
 * Use: useRows<CrewPay>(CREW_PAY_FOR_WORK, [workId])
 */
export const CREW_PAY_FOR_WORK = `
SELECT c.id, c.person_id, p.name, c.role,
  (SELECT COALESCE(SUM(pay), 0) FROM crew_events WHERE crew_work_id = c.id) AS agreed,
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

export const leftToPay = (crew: Pick<CrewPay, 'agreed' | 'paid'>) =>
  Math.max(0, crew.agreed - crew.paid);
