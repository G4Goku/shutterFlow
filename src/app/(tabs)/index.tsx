import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { ChoicePill } from '@/components/ChoicePill';
import { attempt, confirm } from '@/components/FormSheet';
import { HeroPanel } from '@/components/HeroPanel';
import { Icon } from '@/components/Icon';
import { Meter } from '@/components/Meter';
import { PaidRing } from '@/components/PaidRing';
import { PillButton } from '@/components/PillButton';
import { SearchField } from '@/components/SearchField';
import { countOf, SelectMark, someOf, useSelection, type SelectAction, type Selection } from '@/components/Selection';
import { TabList } from '@/components/TabList';
import { Txt } from '@/components/Txt';
import { dayOf, longDate, monthOf, whenIs } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import { deleteRows, setWorksFinished } from '@/data/repository';
import {
  matches, OPEN_EVENTS, WORK_SUMMARIES, WORK_TYPES, type OpenEvent, type WorkSummary, type WorkTypeRow,
} from '@/data/rows';
import { balanceDue, nextEvent, paidPart, rupees } from '@/data/totals';
import { useToday } from '@/data/useToday';
import { colors } from '@/theme/colors';

const openWork = (id: string) => router.push({ pathname: '/work/[id]', params: { id } });

export default function Home() {
  const db = useSQLiteContext();
  const today = useToday();
  const [picked, setPicked] = useState('all');
  const [search, setSearch] = useState('');
  const loaded = useLoadedRows<WorkSummary>(WORK_SUMMARIES);
  const types = useRows<WorkTypeRow>(WORK_TYPES);
  const next = nextEvent(useRows<OpenEvent>(OPEN_EVENTS), today);
  const all = loaded ?? [];

  // Only types that have a work. A type removed later keeps the name saved in its works.
  const used = new Map(all.map((work) => [work.type_id, work.type_name]));
  types.forEach((type) => used.has(type.id) && used.set(type.id, type.name));
  const filter = used.has(picked) ? picked : 'all';
  const works = all.filter((work) =>
    (filter === 'all' || work.type_id === filter)
    && matches([work.client, work.phone, used.get(work.type_id), work.event_text].join(' '), search));
  const selection = useSelection(works.map((work) => work.id));
  if (!loaded) return null;

  const owed = all.reduce((sum, work) => sum + balanceDue(work.budget, work.received), 0);
  const budgets = all.reduce((sum, work) => sum + work.budget, 0);
  const crew = all.reduce((sum, work) => sum + work.crew_to_pay, 0);
  // Results sit right under the search box.
  const searching = !!search.trim();

  const chosen = works.filter((work) => selection.has(work.id));
  const finish = (finished: boolean) => {
    attempt(setWorksFinished(db, selection.selected, finished));
    selection.clear();
  };
  const remove = async () => {
    const yes = await confirm({
      title: `Delete ${countOf(chosen.length, 'work')}?`,
      message: `${someOf(chosen.map((work) => work.client))}. `
        + 'Their events, payments, expenses, crew pay and items are deleted too. This cannot be undone.',
      yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'works', chosen.map((work) => work.id)));
  };
  const actions: SelectAction[] = [
    ...(chosen.some((work) => !work.is_finished) ? [{ label: 'Mark finished', onPress: () => finish(true) }] : []),
    ...(chosen.some((work) => work.is_finished) ? [{ label: 'Open again', onPress: () => finish(false) }] : []),
    { label: 'Delete', danger: true, onPress: () => void remove() },
  ];

  return (
    <TabList
      title="ZF ADMIN" sub={longDate(today)} right={<Txt size={14} color="muted">{countOf(all.length, 'work')}</Txt>}
      rows={works} selection={selection} actions={actions}
      draw={(work) => <WorkCard work={work} selection={selection} />}
      empty={all.length > 0 ? <Txt color="muted" style={styles.none}>Nothing found.</Txt> : (
        <Card style={styles.empty}>
          <Icon name="camera" size={36} color="primary" />
          <Txt size={17} w={700}>No works yet</Txt>
          <Txt size={14} color="muted" style={styles.center}>
            Add a wedding, baptism or any other work to keep its events, money and crew in one place.
          </Txt>
          <PillButton small label="Add your first work" onPress={() => router.push('/work/new')} />
        </Card>
      )}
      hint={works.length > 0
        ? <Txt size={14} color="muted">Press and hold a work to select more than one.</Txt> : undefined}
      search={all.length > 0 && <SearchField label="Search works" value={search} onChange={setSearch} />}
      searchText={search}
      cards={searching ? [] : [
        <HeroPanel key="money" label="Clients owe you" amount={rupees(owed)} onPress={() => router.push('/owed/clients')}>
          {budgets > 0 && (
            <View style={styles.meter}>
              <Meter part={paidPart(budgets, budgets - owed)} />
              <Txt size={14} color="muted">{rupees(budgets - owed)} received of {rupees(budgets)}</Txt>
            </View>
          )}
          <Pressable
            accessibilityRole="button" onPress={() => router.push('/owed/crew')}
            style={({ pressed }) => [styles.crew, pressed && styles.pressed]}
          >
            <Icon name="people" size={20} color="primary" />
            <Txt size={15} color="muted" style={styles.fill}>You owe crew</Txt>
            <Txt size={17} w={700}>{rupees(crew)}</Txt>
            <Icon name="next" size={20} color="primary" />
          </Pressable>
        </HeroPanel>,
        next && (
          <Card key="next" style={styles.row} onPress={() => openWork(next.work_id)}>
            <View style={styles.date}>
              <Txt size={20} line={24} w={700} color="primary" maxFontSizeMultiplier={1.2}>{dayOf(next.date)}</Txt>
              <Txt size={12} line={16} w={700} color="primary" maxFontSizeMultiplier={1.2}>{monthOf(next.date)}</Txt>
            </View>
            <View style={styles.fill}>
              <Txt w={700}>{next.name}, {next.client}</Txt>
              <Txt size={14} color="muted">
                <Txt size={14} w={700} color="primary">{whenIs(next.date, today)}</Txt>, {next.place}
              </Txt>
            </View>
            <Icon name="next" size={20} />
          </Card>
        ),
      ]}
      filters={used.size > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.pills}>
          <ChoicePill label="All" on={filter === 'all'} onPress={() => setPicked('all')} />
          {[...used].map(([id, name]) => (
            <ChoicePill key={id} label={name} on={filter === id} onPress={() => setPicked(id)} />
          ))}
        </ScrollView>
      )}
    />
  );
}

function WorkCard({ work, selection }: { work: WorkSummary; selection: Selection }) {
  const due = balanceDue(work.budget, work.received);
  const done = `${work.events_done} of ${work.events_total} done`;
  return (
    <Card style={styles.row} {...selection.bind(work.id, () => openWork(work.id))}>
      <SelectMark selection={selection} id={work.id} />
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
  crew: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingTop: 12, borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  meter: { gap: 8, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  date: {
    minWidth: 52, minHeight: 52, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  right: { alignItems: 'flex-end' },
  filters: { marginHorizontal: -20 },
  pills: { gap: 8, paddingHorizontal: 20 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 20 },
  center: { textAlign: 'center' },
  none: { padding: 20, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
