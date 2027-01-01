import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { HeroPanel } from '@/components/HeroPanel';
import { Icon } from '@/components/Icon';
import { ItemPayLine } from '@/components/ItemPayLine';
import { LinkButton, PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { countOf } from '@/components/Selection';
import { recordPayout, settlePeople } from '@/components/settle';
import { Txt } from '@/components/Txt';
import {
  ALL_CREW_EVENTS, ALL_CREW_ITEMS, CREW_OWED, leftToPay, type CrewEventPay, type CrewItemPay, type CrewOwed,
} from '@/data/crewPay';
import { showDate } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { rupees } from '@/data/totals';
import { colors } from '@/theme/colors';

/** Who you owe, and for which events and items. A person is paid for a whole work, so what is paid comes off the work. */
export default function OweCrew() {
  const db = useSQLiteContext();
  const rows = useLoadedRows<CrewOwed>(CREW_OWED);
  const events = useLoadedRows<CrewEventPay>(ALL_CREW_EVENTS);
  const items = useLoadedRows<CrewItemPay>(ALL_CREW_ITEMS);
  if (!rows || !events || !items) return <Screen title="You owe crew" />;

  const owed = rows.map((row) => ({ ...row, left: leftToPay(row) }));
  const sum = (list: typeof owed) => list.reduce((total, row) => total + row.left, 0);
  const people = [...new Set(owed.map((row) => row.person_id))].map((id) => owed.filter((row) => row.person_id === id));

  return (
    <Screen
      title="You owe crew"
      footer={people.length > 1 && <PillButton label="Settle everything" onPress={() => settlePeople(db, owed)} />}
    >
      <HeroPanel label={people.length > 0 ? `To ${countOf(people.length, 'person', 'people')}` : 'Total'} amount={rupees(sum(owed))} />
      {people.map((works) => (
        <Card key={works[0].person_id} style={styles.card}>
          <View style={styles.head}>
            <View style={styles.initial}>
              <Txt w={800} color="primary" maxFontSizeMultiplier={1.2}>{[...works[0].name][0]?.toUpperCase()}</Txt>
            </View>
            <Txt size={17} w={700} style={styles.fill}>{works[0].name}</Txt>
            <View style={styles.right}>
              <Txt size={17} w={700} color="due">{rupees(sum(works))}</Txt>
              <Txt size={13} color="muted">to pay</Txt>
            </View>
          </View>
          {works.map((work) => (
            <View key={work.id} style={styles.work}>
              <Pressable
                accessibilityRole="button" accessibilityHint="Opens the people of this work" style={styles.head}
                onPress={() => router.push({ pathname: '/work/[id]/crew', params: { id: work.work_id } })}
              >
                <View style={styles.fill}>
                  <Txt size={15} w={700}>{work.client}</Txt>
                  <Txt size={14} color="muted">{work.type_name}, {work.role}</Txt>
                </View>
                <Icon name="next" size={20} />
              </Pressable>
              {events.filter((event) => event.crew_work_id === work.id).map((event) => (
                <View key={event.event_id} style={styles.line}>
                  <Txt size={15} color="muted" style={styles.shrink}>{event.name}, {showDate(event.date)}</Txt>
                  <Txt size={15} w={700}>{rupees(event.pay)}</Txt>
                </View>
              ))}
              {items.filter((item) => item.crew_work_id === work.id).map((item) => (
                <ItemPayLine key={item.item_id} item={item} />
              ))}
              {work.paid > 0 && (
                <View style={styles.line}>
                  <Txt size={15} color="muted">Already paid</Txt>
                  <Txt size={15} w={700} color="ok">{rupees(-work.paid)}</Txt>
                </View>
              )}
              <View style={[styles.line, styles.center]}>
                <LinkButton label="Record payment" onPress={() => recordPayout(db, work, work.left)} />
                <Txt size={15} w={700} color="due">{rupees(work.left)} left</Txt>
              </View>
            </View>
          ))}
          <PillButton small kind="quiet" label={`Settle ${rupees(sum(works))}`} onPress={() => settlePeople(db, works)} />
        </Card>
      ))}
      {people.length === 0 && <Txt color="muted" style={styles.none}>You owe the crew nothing.</Txt>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  initial: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  right: { alignItems: 'flex-end' },
  work: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  center: { alignItems: 'center' },
  none: { padding: 20, textAlign: 'center' },
});
