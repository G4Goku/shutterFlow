import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { ChoicePill } from '@/components/ChoicePill';
import { HeroPanel } from '@/components/HeroPanel';
import { Icon } from '@/components/Icon';
import { PaidRing } from '@/components/PaidRing';
import { PillButton } from '@/components/PillButton';
import { BAR_SPACE, TabTitle } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { dayOf, monthOf } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import { OPEN_EVENTS, WORK_SUMMARIES, WORK_TYPES, type OpenEvent, type WorkSummary, type WorkTypeRow } from '@/data/rows';
import { balanceDue, nextEvent, paidPart, rupees } from '@/data/totals';
import { useToday } from '@/data/useToday';
import { colors } from '@/theme/colors';

const openWork = (id: string) => router.push({ pathname: '/work/[id]', params: { id } });

export default function Home() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const [picked, setPicked] = useState('all');
  const loaded = useLoadedRows<WorkSummary>(WORK_SUMMARIES);
  const types = useRows<WorkTypeRow>(WORK_TYPES);
  const next = nextEvent(useRows<OpenEvent>(OPEN_EVENTS), today);
  if (!loaded) return null;

  // Only types that have a work. A type removed later keeps the name saved in its works.
  const used = new Map(loaded.map((work) => [work.type_id, work.type_name]));
  types.forEach((type) => used.has(type.id) && used.set(type.id, type.name));
  const filter = used.has(picked) ? picked : 'all';
  const works = filter === 'all' ? loaded : loaded.filter((work) => work.type_id === filter);

  const owed = loaded.reduce((sum, work) => sum + balanceDue(work.budget, work.received), 0);
  const crew = loaded.reduce((sum, work) => sum + work.crew_to_pay, 0);

  return (
    <FlatList
      data={works}
      keyExtractor={(work) => work.id}
      renderItem={({ item }) => <WorkCard work={item} />}
      ItemSeparatorComponent={Gap}
      contentContainerStyle={{
        paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 24 + BAR_SPACE + insets.bottom,
      }}
      ListHeaderComponent={
        <View style={styles.header}>
          <TabTitle
            title="ShutterFlow"
            right={<Txt size={14} color="muted">{loaded.length === 1 ? '1 work' : `${loaded.length} works`}</Txt>}
          />
          <HeroPanel label="Clients owe you" amount={rupees(owed)}>
            <View style={styles.crew}>
              <Txt size={15} color="heroMuted">You owe crew</Txt>
              <Txt size={15} w={700}>{rupees(crew)}</Txt>
            </View>
          </HeroPanel>
          {next && (
            <Card style={styles.row} onPress={() => openWork(next.work_id)}>
              <View style={styles.date}>
                <Txt size={20} line={24} w={700} color="primary" maxFontSizeMultiplier={1.2}>{dayOf(next.date)}</Txt>
                <Txt size={12} line={16} w={700} color="primary" maxFontSizeMultiplier={1.2}>{monthOf(next.date)}</Txt>
              </View>
              <View style={styles.fill}>
                <Txt w={700}>{next.name}, {next.client}</Txt>
                <Txt size={14} color="muted">{next.date === today ? `Today, ${next.place}` : next.place}</Txt>
              </View>
              <Icon name="next" size={20} />
            </Card>
          )}
          {used.size > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.pills}>
              <ChoicePill label="All" on={filter === 'all'} onPress={() => setPicked('all')} />
              {[...used].map(([id, name]) => (
                <ChoicePill key={id} label={name} on={filter === id} onPress={() => setPicked(id)} />
              ))}
            </ScrollView>
          )}
        </View>
      }
      ListEmptyComponent={
        <Card style={styles.empty}>
          <Icon name="camera" size={36} color="primary" />
          <Txt size={17} w={700}>No works yet</Txt>
          <Txt size={14} color="muted" style={styles.center}>
            Add a wedding, baptism or any other work to keep its events, money and crew in one place.
          </Txt>
          <PillButton small label="Add your first work" onPress={() => router.push('/work/new')} />
        </Card>
      }
    />
  );
}

const Gap = () => <View style={styles.gap} />;

function WorkCard({ work }: { work: WorkSummary }) {
  const due = balanceDue(work.budget, work.received);
  const done = `${work.events_done} of ${work.events_total} done`;
  return (
    <Card style={styles.row} onPress={() => openWork(work.id)}>
      <PaidRing part={paidPart(work.budget, work.received)} icon={work.icon_key} />
      <View style={styles.fill}>
        <Txt size={17} w={700}>{work.client}</Txt>
        <Txt size={14} color="muted">{work.type_name}, {work.is_finished ? 'finished' : done}</Txt>
      </View>
      {work.budget > 0 ? (
        <View style={styles.right}>
          <Txt w={700} color={due ? 'due' : 'ok'}>{due ? rupees(due) : 'Paid'}</Txt>
          <Txt size={13} color="muted">{due ? 'due' : 'in full'}</Txt>
        </View>
      ) : <Txt size={13} color="muted">No budget</Txt>}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: 16, paddingBottom: 16 },
  crew: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 14, borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.22)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  date: {
    minWidth: 52, minHeight: 52, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  right: { alignItems: 'flex-end' },
  filters: { marginHorizontal: -20 },
  pills: { gap: 8, paddingHorizontal: 20 },
  gap: { height: 10 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 20 },
  center: { textAlign: 'center' },
});
