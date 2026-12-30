import { useLocalSearchParams } from 'expo-router';

import { useLoadedRows } from './db';
import { WORK, type WorkRow } from './rows';

/** The work whose id is in the address of this screen. Empty while loading, or once it is deleted. */
export function useWork() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return { id, work: useLoadedRows<WorkRow>(WORK, [id])?.[0] };
}
