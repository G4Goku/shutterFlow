import { DatabaseSync } from 'node:sqlite';

/** The parts of expo-sqlite the app uses, on top of the SQLite inside Node. */
export function openPhone(file = ':memory:'): any {
  const db = new DatabaseSync(file);
  const flat = (params: any[]) => (Array.isArray(params[0]) ? params[0] : params);
  const phone = {
    execAsync: async (sql: string) => db.exec(sql),
    runAsync: async (sql: string, ...params: any[]) => db.prepare(sql).run(...flat(params)),
    getAllAsync: async (sql: string, ...params: any[]) => db.prepare(sql).all(...flat(params)).map((row) => ({ ...row })),
    getFirstAsync: async (sql: string, ...params: any[]) => db.prepare(sql).get(...flat(params)) ?? null,
    withTransactionAsync: async (task: () => Promise<void>) => {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
  return phone;
}
