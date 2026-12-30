import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { today } from './dates';

/** Today's date. Checked again when the app comes back to the front on another day. */
export function useToday() {
  const [date, setDate] = useState(today);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && setDate(today()));
    return () => sub.remove();
  }, []);
  return date;
}
