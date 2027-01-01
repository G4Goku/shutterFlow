import { router, useNavigation } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { clamp, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Card } from '@/components/Card';
import { openSheet } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { RoundButton } from '@/components/PillButton';
import { countOf } from '@/components/Selection';
import { BAR_SPACE } from '@/components/TabBar';
import { Txt } from '@/components/Txt';
import { dayOf, longDate, monthName, monthNumber, monthStart, showDate, today, WEEK, weeksOf } from '@/data/dates';
import { useRows } from '@/data/db';
import { DATED_EVENTS, type DatedEvent } from '@/data/rows';
import { colors } from '@/theme/colors';

/** Heights inside a day: its number, and one label with the space under it. */
const NUMBER = 28;
const LABEL = 19;

const isOver = (event: DatedEvent) => event.is_done === 1 || event.is_finished === 1;

/**
 * One month at a time, with the works on their dates.
 * "month" alone says which one is open. What slides is only drawn after it, so quick taps cannot get lost.
 */
export default function Calendar() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const events = useRows<DatedEvent>(DATED_EVENTS);
  const now = today();
  const thisMonth = monthNumber(now);
  const [month, setMonth] = useState(thisMonth);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width } = size;
  const turn = (by: number) => setMonth((old) => old + by);

  // The tab always opens on the month of today. Coming back from a work does not change the month.
  // @ts-expect-error: only the navigation of a tab has tabPress.
  useEffect(() => navigation.addListener('tabPress', () => setMonth(monthNumber(today()))), [navigation]);

  // Where the months stand: 5.5 is halfway between month 5 and 6.
  const place = useSharedValue(month);
  const from = useSharedValue(month);
  const swipedAt = useSharedValue(0);
  const [origin] = useState(month);
  useLayoutEffect(() => {
    // Only the months beside the open one are drawn, so it never slides further than one.
    place.set(clamp(place.get(), month - 1, month + 1));
    place.set(withTiming(month, { duration: 240 }));
  }, [month, place]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: (origin - place.get()) * width }] }));
  const swipe = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-20, 20],
    onActivate: () => from.set(place.get()),
    onUpdate: (event) => {
      if (width > 0) place.set(clamp(from.get() - event.translationX / width, month - 1, month + 1));
    },
    onDeactivate: (event) => {
      swipedAt.set(Date.now());
      const by = event.translationX < -width / 4 || event.velocityX < -500 ? 1
        : event.translationX > width / 4 || event.velocityX > 500 ? -1 : 0;
      if (by === 0) place.set(withTiming(month, { duration: 180 }));
      else scheduleOnRN(turn, by);
    },
  });

  const byDate = new Map<string, DatedEvent[]>();
  for (const event of events) byDate.set(event.date, [...(byDate.get(event.date) ?? []), event]);
  // With a mouse, the end of a swipe is also a click on the day under it.
  const openDay = (date: string, list: DatedEvent[]) => {
    if (Date.now() - swipedAt.get() > 300) showDay(date, list);
  };

  const first = monthStart(month);
  const inMonth = events.filter((event) => event.date.startsWith(first.slice(0, 7))).length;

  return (
    <View style={[styles.page, { paddingTop: insets.top + 16, paddingBottom: BAR_SPACE + insets.bottom }]}>
      <View style={styles.head}>
        <View style={styles.fill} accessibilityLiveRegion="polite">
          <Txt accessibilityRole="header" size={24} line={30} w={800} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {monthName(first)}
          </Txt>
          <Txt size={14} color="muted" numberOfLines={1}>{first.slice(0, 4)}, {countOf(inMonth, 'event')}</Txt>
        </View>
        {month !== thisMonth && (
          <Pressable
            accessibilityRole="button" accessibilityLabel="Go to this month" onPress={() => setMonth(thisMonth)}
            style={({ pressed }) => [styles.today, pressed && styles.pressed]}
          >
            <Txt size={15} w={800} color="primary" maxFontSizeMultiplier={1.2}>{dayOf(now)}</Txt>
          </Pressable>
        )}
        <RoundButton icon="back" label="Month before" onPress={() => turn(-1)} />
        <RoundButton icon="next" label="Next month" onPress={() => turn(1)} />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEK.map((name) => (
          <Txt key={name} size={12} w={700} color="muted" maxFontSizeMultiplier={1.2} style={styles.weekday}>{name}</Txt>
        ))}
      </View>
      <GestureDetector gesture={swipe}>
        <View
          style={styles.months}
          onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
        >
          {width > 0 && (
            <Animated.View style={[styles.fill, slide]}>
              {[month - 1, month, month + 1].map((number) => (
                <View
                  key={number} style={[styles.month, { width, left: (number - origin) * width }]}
                  aria-hidden={number !== month} importantForAccessibility={number === month ? 'auto' : 'no-hide-descendants'}
                >
                  <Month first={monthStart(number)} now={now} byDate={byDate} height={size.height} openDay={openDay} />
                </View>
              ))}
            </Animated.View>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}

type OpenDay = (date: string, events: DatedEvent[]) => void;
type MonthProps = { first: string; now: string; byDate: Map<string, DatedEvent[]>; height: number; openDay: OpenDay };

function Month({ first, now, byDate, height, openDay }: MonthProps) {
  const weeks = weeksOf(first);
  const room = Math.max(1, Math.floor((height / weeks.length - NUMBER) / LABEL));
  return (
    <View style={styles.fill}>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.row}>
          {week.map((date) => (
            <Day
              key={date} date={date} events={byDate.get(date) ?? []} room={room} isToday={date === now}
              isOther={date.slice(0, 7) !== first.slice(0, 7)} openDay={openDay}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function Day({ date, events, room, isToday, isOther, openDay }: {
  date: string; events: DatedEvent[]; room: number; isToday: boolean; isOther: boolean; openDay: OpenDay;
}) {
  // The last place tells how many more there are.
  const shown = events.length > room ? events.slice(0, room - 1) : events;
  const more = events.length - shown.length;
  const names = events.map((event) => `${event.client}, ${event.name}`).join('. ');
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${showDate(date)}${isToday ? ', today' : ''}. ${names || 'Nothing'}`}
      onPress={() => openDay(date, events)}
      style={({ pressed }) => [styles.day, pressed && styles.dayPressed]}
    >
      <View style={isOther && styles.other}>
        <View style={[styles.number, isToday && styles.numberToday]}>
          <Txt size={12} line={16} w={700} color={isToday ? 'onPrimary' : 'ink'} maxFontSizeMultiplier={1}>{dayOf(date)}</Txt>
        </View>
        {shown.map((event) => (
          <View key={event.id} style={[styles.label, isOver(event) && styles.labelOver]}>
            <Txt
              size={10} line={14} w={700} color={isOver(event) ? 'muted' : 'onPrimary'} numberOfLines={1} ellipsizeMode="clip"
              maxFontSizeMultiplier={1}
            >
              {event.client}
            </Txt>
          </View>
        ))}
        {more > 0 && (
          <Txt size={11} line={16} w={700} color="primary" maxFontSizeMultiplier={1} style={styles.more}>+{more}</Txt>
        )}
      </View>
    </Pressable>
  );
}

function showDay(date: string, events: DatedEvent[]) {
  openSheet(longDate(date), (close) => (events.length === 0
    ? <Txt size={15} color="muted">No works on this day.</Txt>
    : events.map((event) => (
      <Card
        key={event.id} style={styles.event}
        onPress={() => {
          close();
          router.push({ pathname: '/work/[id]', params: { id: event.work_id } });
        }}
      >
        <View style={styles.icon}><Icon name={event.icon_key} size={22} color={isOver(event) ? 'muted' : 'primary'} /></View>
        <View style={styles.fill}>
          <Txt w={700}>{event.client}</Txt>
          <Txt size={14} color="muted">{event.name}, {event.place}</Txt>
          {isOver(event) && <Txt size={14} w={600} color="ok">{event.is_done ? 'Done' : 'Work finished'}</Txt>}
        </View>
        <Icon name="next" size={20} />
      </Card>
    ))));
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  today: {
    width: 48, height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  week: { flexDirection: 'row', paddingBottom: 6 },
  weekday: { flex: 1, textAlign: 'center' },
  months: { flex: 1, overflow: 'hidden' },
  month: { position: 'absolute', top: 0, bottom: 0 },
  row: { flex: 1, flexDirection: 'row', borderTopWidth: 1, borderColor: colors.line },
  day: { flex: 1, paddingHorizontal: 1, borderRightWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  dayPressed: { backgroundColor: colors.soft },
  other: { opacity: 0.4 },
  number: { alignSelf: 'center', width: 22, height: 22, marginVertical: 3, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  numberToday: { backgroundColor: colors.primary },
  label: { height: LABEL - 2, marginBottom: 2, paddingHorizontal: 3, borderRadius: 4, justifyContent: 'center', backgroundColor: colors.primary, overflow: 'hidden' },
  labelOver: { backgroundColor: colors.soft },
  more: { textAlign: 'center' },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
});
