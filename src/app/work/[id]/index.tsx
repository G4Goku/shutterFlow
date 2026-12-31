import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm, notify, openForm, openMenu, type FormField } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { PaidRing } from '@/components/PaidRing';
import { DotsButton, LinkButton, PillButton, RoundButton } from '@/components/PillButton';
import { Screen, Section } from '@/components/Screen';
import { countOf, SelectMark, someOf, useSelection, type SelectAction } from '@/components/Selection';
import { recordPayment } from '@/components/settle';
import { CheckMark } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { CREW_PAY_FOR_WORK, type CrewPay } from '@/data/crewPay';
import { dayOf, monthOf, showDate } from '@/data/dates';
import { useLoadedRows, useRows } from '@/data/db';
import {
  addEvent, deleteEvent, deleteRows, deleteWork, peopleOnEvent, setEventsDone, setWorksFinished, updateEvent,
} from '@/data/repository';
import {
  EVENTS_FOR_WORK, EXPENSES_FOR_WORK, ITEMS_FOR_WORK, OPEN_EVENTS, PAYMENTS_FOR_WORK, type EventRow, type ExpenseRow,
  type ItemRow, type OpenEvent, type PaymentRow,
} from '@/data/rows';
import { balanceDue, bookedOn, crewToPay, expensesTotal, paidPart, received, rupees } from '@/data/totals';
import { useWork } from '@/data/useWork';
import { colors } from '@/theme/colors';

export default function Work() {
  const db = useSQLiteContext();
  const { id, work } = useWork();
  const events = useRows<EventRow>(EVENTS_FOR_WORK, [id]);
  const payments = useLoadedRows<PaymentRow>(PAYMENTS_FOR_WORK, [id]);
  const crew = useLoadedRows<CrewPay>(CREW_PAY_FOR_WORK, [id]);
  const items = useRows<ItemRow>(ITEMS_FOR_WORK, [id]);
  const expenses = useRows<ExpenseRow>(EXPENSES_FOR_WORK, [id]);
  const booked = useRows<OpenEvent>(OPEN_EVENTS);
  const selection = useSelection(events.map((event) => event.id));
  if (!work || !payments || !crew) return <Screen title="" />;

  const got = received(payments);
  const due = balanceDue(work.budget, got);
  const toPay = crewToPay(crew);
  const extra = Object.entries(JSON.parse(work.extra_values) as Record<string, string>).filter(([, value]) => value);
  const open = (page: 'payments' | 'crew' | 'items' | 'expenses' | 'edit') =>
    router.push({ pathname: `/work/[id]/${page}`, params: { id } });

  const eventFields: FormField[] = [
    { key: 'name', label: 'Event name', placeholder: 'Like Haldi' },
    { key: 'date', label: 'Date', kind: 'date', note: (date) => bookedOn(booked, date, id) },
    { key: 'place', label: 'Place', placeholder: 'Hall, church, city' },
  ];
  const add = () => openForm({
    title: 'Add event', fields: eventFields,
    onSave: ({ name, date, place }) => addEvent(db, id, { name, date, place }),
  });
  const removeEvent = async (event: EventRow) => {
    const people = await peopleOnEvent(db, event.id);
    const yes = await confirm({
      title: `Delete ${event.name}?`,
      message: people.length > 0 ? `${people.join(', ')} worked it. Their pay for this event is removed too.` : undefined,
      yes: 'Delete',
    });
    if (yes) attempt(deleteEvent(db, event.id));
  };
  const editEvent = (event: EventRow) => openForm({
    title: 'Edit event', fields: eventFields, initial: { name: event.name, date: event.date, place: event.place },
    onSave: ({ name, date, place }) => updateEvent(db, event.id, { name, date, place }),
    onDelete: () => void removeEvent(event), deleteLabel: 'Delete event',
  });

  const picked = events.filter((event) => selection.has(event.id));
  const mark = (done: boolean) => {
    attempt(setEventsDone(db, selection.selected, done));
    selection.clear();
  };
  const removePicked = async () => {
    const people = new Set((await Promise.all(picked.map((event) => peopleOnEvent(db, event.id)))).flat());
    const yes = await confirm({
      title: `Delete ${countOf(picked.length, 'event')}?`,
      message: `${someOf(picked.map((event) => event.name))}.`
        + (people.size > 0 ? ` ${someOf([...people])} worked there. Their pay for these events is removed too.` : ''),
      yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'events', picked.map((event) => event.id)));
  };
  const actions: SelectAction[] = [
    ...(picked.some((event) => !event.is_done) ? [{ label: 'Mark done', onPress: () => mark(true) }] : []),
    ...(picked.some((event) => event.is_done) ? [{ label: 'Mark not done', onPress: () => mark(false) }] : []),
    { label: 'Delete', danger: true, onPress: () => void removePicked() },
  ];

  const remove = async () => {
    const yes = await confirm({
      title: `Delete ${work.client}?`,
      message: 'Its events, payments, expenses, crew pay and items are deleted too. This cannot be undone.', yes: 'Delete',
    });
    if (!yes) return;
    router.dismissTo('/');
    attempt(deleteWork(db, id));
  };
  const menu = () => openMenu(work.client, [
    { label: 'Edit details', onPress: () => open('edit') },
    {
      label: work.is_finished ? 'Open it again' : 'Mark as finished',
      onPress: () => attempt(setWorksFinished(db, [id], !work.is_finished)),
    },
    { label: 'Delete work', danger: true, onPress: () => void remove() },
  ]);
  const call = (phone: string) =>
    Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => notify('This phone cannot make the call.'));

  return (
    <Screen
      title={work.client} sub={work.is_finished ? `${work.type_name}, finished` : work.type_name}
      right={<RoundButton icon="dots" label="More" onPress={menu} />}
      selection={selection} actions={actions}
    >
      <Card style={styles.money} onPress={() => open('payments')}>
        <PaidRing size={64} part={paidPart(work.budget, got)} icon={work.icon_key} />
        <View style={styles.fill}>
          <View style={styles.amounts}>
            <Amount label="Received" value={rupees(got)} color="ok" />
            <Amount label="Due" value={rupees(due)} color="due" />
          </View>
          <Txt size={13} color="muted">of {rupees(work.budget)} budget</Txt>
        </View>
        <Icon name="next" size={20} />
      </Card>

      {(due > 0 || !!work.phone) && (
        <View style={styles.quick}>
          {!!work.phone && (
            <PillButton small kind="quiet" icon="phone" label="Call" style={styles.quickButton} onPress={() => void call(work.phone ?? '')} />
          )}
          {due > 0 && (
            <PillButton small kind="quiet" icon="rupee" label="Record payment" style={styles.quickButton} onPress={() => recordPayment(db, work, due)} />
          )}
        </View>
      )}

      <Card style={styles.events}>
        <Section title="Events" right={<LinkButton label="+ Add" onPress={add} />} />
        {events.map((event) => (
          <View key={event.id} style={styles.event}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: !!event.is_done }}
              accessibilityLabel={`${event.name}, ${showDate(event.date)}, ${event.place}`}
              style={styles.eventMain}
              {...selection.bind(event.id, () => attempt(setEventsDone(db, [event.id], !event.is_done)))}
            >
              <SelectMark selection={selection} id={event.id} />
              <View style={styles.date}>
                <Txt size={18} line={22} w={700} color="primary" maxFontSizeMultiplier={1.2}>{dayOf(event.date)}</Txt>
                <Txt size={12} line={16} w={700} color="primary" maxFontSizeMultiplier={1.2}>{monthOf(event.date)}</Txt>
              </View>
              <View style={styles.fill}>
                <Txt size={15} w={700}>{event.name}</Txt>
                <Txt size={14} color="muted">{event.place}</Txt>
              </View>
              {(!selection.active || !!event.is_done) && <CheckMark on={!!event.is_done} />}
            </Pressable>
            {!selection.active && <DotsButton label={`Edit ${event.name}`} onPress={() => editEvent(event)} />}
          </View>
        ))}
        {events.length > 1 && (
          <Txt size={13} color="muted" style={styles.hint}>Tap when done. Press and hold to select more than one.</Txt>
        )}
        {events.length === 0 && <Txt size={14} color="muted" style={styles.none}>No events yet.</Txt>}
      </Card>

      <View style={styles.pair}>
        <Card style={styles.tile} onPress={() => open('crew')}>
          <Icon name="people" color="primary" />
          <Txt w={700}>People</Txt>
          <Txt size={14} color="muted">{crew.length === 1 ? '1 person' : `${crew.length} people`}</Txt>
          <Txt size={14} w={700} color={toPay ? 'due' : crew.length ? 'ok' : 'primary'}>
            {toPay ? `${rupees(toPay)} to pay` : crew.length ? 'All paid' : 'Add people'}
          </Txt>
        </Card>
        <Card style={styles.tile} onPress={() => open('items')}>
          <Icon name="box" color="primary" />
          <Txt w={700}>Items</Txt>
          <Txt size={14} color="muted">{items.filter((item) => item.delivered_on).length} of {items.length} delivered</Txt>
          <Txt size={14} w={700} color="primary">See list</Txt>
        </Card>
      </View>

      <Card style={styles.expenses} onPress={() => open('expenses')}>
        <Icon name="receipt" color="primary" />
        <View style={styles.fill}>
          <Txt w={700}>Other expenses</Txt>
          <Txt size={14} color="muted">
            {expenses.length > 0 ? [...new Set(expenses.map((expense) => expense.category))].join(', ') : 'Travel, food and more'}
          </Txt>
        </View>
        <Txt size={expenses.length ? 16 : 14} w={700} color={expenses.length ? 'ink' : 'primary'}>
          {expenses.length > 0 ? rupees(expensesTotal(expenses)) : 'Add expenses'}
        </Txt>
        <Icon name="next" size={20} />
      </Card>

      {(!!work.phone || extra.length > 0) && (
        <View>
          {!!work.phone && (
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Call ${work.phone}`} style={styles.line}
              onPress={() => void call(work.phone ?? '')}
            >
              <Txt size={15} color="muted">Phone</Txt>
              <Txt size={15} w={700} color="primary">{work.phone}</Txt>
            </Pressable>
          )}
          {extra.map(([name, value]) => (
            <View key={name} style={styles.line}>
              <Txt size={15} color="muted" style={styles.shrink}>{name}</Txt>
              <Txt size={15} w={700} style={styles.value}>{value}</Txt>
            </View>
          ))}
        </View>
      )}
      {!!work.notes && (
        <Card>
          <Txt w={700}>Notes</Txt>
          <Txt size={14} color="muted" line={20}>{work.notes}</Txt>
        </Card>
      )}
    </Screen>
  );
}

function Amount({ label, value, color }: { label: string; value: string; color: 'ok' | 'due' }) {
  return (
    <View style={styles.amount}>
      <Txt size={13} color="muted">{label}</Txt>
      <Txt size={19} w={700} color={color}>{value}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  money: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  fill: { flex: 1 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickButton: { flexGrow: 1, paddingHorizontal: 10 },
  pair: { flexDirection: 'row', gap: 12 },
  // Large amounts go under each other on a small phone, so they are never cut off.
  amounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  amount: { flexGrow: 1, minWidth: '42%' },
  events: { paddingTop: 6, paddingBottom: 4, paddingRight: 6 },
  event: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line },
  eventMain: { flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  date: { minWidth: 36, alignItems: 'center' },
  none: { paddingBottom: 14 },
  hint: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  expenses: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { flex: 1, minHeight: 92, gap: 2 },
  line: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  shrink: { flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
});
