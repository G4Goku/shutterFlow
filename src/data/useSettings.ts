import { useRows } from './db';

export function useSettings() {
  const rows = useRows<{ key: string; value: string }>('SELECT key, value FROM settings');
  const read = <T>(key: string, empty: T): T => {
    const row = rows.find((entry) => entry.key === key);
    return row ? JSON.parse(row.value) : empty;
  };
  return {
    roles: read<string[]>('roles', []),
    extraFields: read<string[]>('extra_fields', []),
    lastBackup: read('last_backup', ''),
  };
}
