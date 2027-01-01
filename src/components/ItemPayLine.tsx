import { StyleSheet, View } from 'react-native';

import type { CrewItemPay } from '@/data/crewPay';
import { deliveryNote } from '@/data/dates';
import { rupees } from '@/data/totals';

import { Icon } from './Icon';
import { Txt } from './Txt';

/** An item a person is responsible for, where it stands, and the pay for it. */
export function ItemPayLine({ item }: { item: CrewItemPay }) {
  return (
    <View style={styles.line}>
      <Icon name="box" size={18} color={item.delivered_on ? 'ok' : 'primary'} />
      <View style={styles.fill}>
        <Txt size={15} color="muted">{item.name}</Txt>
        <Txt size={13} color={item.delivered_on ? 'ok' : 'muted'}>{deliveryNote(item)}</Txt>
      </View>
      {item.pay > 0
        ? <Txt size={15} w={700}>{rupees(item.pay)}</Txt>
        : <Txt size={13} color="muted">No extra pay</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  fill: { flex: 1 },
});
