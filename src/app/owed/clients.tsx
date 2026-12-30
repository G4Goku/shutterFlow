import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { HeroPanel } from '@/components/HeroPanel';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { countOf } from '@/components/Selection';
import { recordPayment, settleClients } from '@/components/settle';
import { Txt } from '@/components/Txt';
import { showDate } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { ALL_EVENTS, WORK_SUMMARIES, type EventRow, type WorkSummary } from '@/data/rows';
import { balanceDue, rupees } from '@/data/totals';
import { colors } from '@/theme/colors';

/** Which client owes how much, and for which events. Clients pay for a whole work, so each work has one amount due. */
export default function ClientsOwe() {
  const db = useSQLiteContext();
  const all = useLoadedRows<WorkSummary>(WORK_SUMMARIES);
  const events = useLoadedRows<EventRow>(ALL_EVENTS);
  if (!all || !events) return <Screen title="Clients owe you" />;

  const works = all.map((work) => ({ ...work, due: balanceDue(work.budget, work.received) })).filter((work) => work.due > 0);
  const total = works.reduce((sum, work) => sum + work.due, 0);

  return (
    <Screen
      title="Clients owe you"
      footer={works.length > 1 && <PillButton label="Settle everything" onPress={() => settleClients(db, works)} />}
    >
      <HeroPanel label={works.length > 0 ? `From ${countOf(works.length, 'work')}` : 'Total'} amount={rupees(total)} />
      {works.map((work) => (
        <Card key={work.id} style={styles.card}>
          <Pressable
            accessibilityRole="button" accessibilityHint="Opens the work" style={styles.head}
            onPress={() => router.push({ pathname: '/work/[id]', params: { id: work.id } })}
          >
            <View style={styles.fill}>
              <Txt size={17} w={700}>{work.client}</Txt>
              <Txt size={14} color="muted">{work.is_finished ? `${work.type_name}, finished` : work.type_name}</Txt>
            </View>
            <View style={styles.right}>
              <Txt size={17} w={700} color="due">{rupees(work.due)}</Txt>
              <Txt size={13} color="muted">due</Txt>
            </View>
            <Icon name="next" size={20} />
          </Pressable>
          <View style={styles.lines}>
            {events.filter((event) => event.work_id === work.id).map((event) => (
              <View key={event.id} style={styles.line}>
                <Txt size={15} color="muted" style={styles.shrink}>{event.name}</Txt>
                <Txt size={15} color="muted">{showDate(event.date)}</Txt>
              </View>
            ))}
          </View>
          <View style={styles.lines}>
            <View style={styles.line}>
              <Txt size={15} color="muted">Budget</Txt>
              <Txt size={15} w={700}>{rupees(work.budget)}</Txt>
            </View>
            <View style={styles.line}>
              <Txt size={15} color="muted">Received</Txt>
              <Txt size={15} w={700} color="ok">{rupees(work.received)}</Txt>
            </View>
          </View>
          <View style={styles.buttons}>
            <PillButton small kind="outline" label="Record payment" style={styles.grow} onPress={() => recordPayment(db, work, work.due)} />
            <PillButton small kind="quiet" label="Settle" style={styles.grow} onPress={() => settleClients(db, [work])} />
          </View>
        </Card>
      ))}
      {works.length === 0 && <Txt color="muted" style={styles.none}>No client owes you anything.</Txt>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  right: { alignItems: 'flex-end' },
  lines: { paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grow: { flexGrow: 1 },
  none: { padding: 20, textAlign: 'center' },
});
