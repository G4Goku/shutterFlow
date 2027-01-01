import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { attempt, confirm } from '@/components/FormSheet';
import { Icon } from '@/components/Icon';
import { SearchField } from '@/components/SearchField';
import { countOf, SelectMark, someOf, useSelection, type SelectAction } from '@/components/Selection';
import { TabList } from '@/components/TabList';
import { Txt } from '@/components/Txt';
import { showDate, toIso } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { deleteRows, setQuotesSent } from '@/data/repository';
import { matches, QUOTES, toQuote, type QuoteRow } from '@/data/rows';
import { rupees } from '@/data/totals';
import { quoteTotal, type Quote } from '@/quote/types';
import { colors } from '@/theme/colors';

const STATUS = {
  draft: { name: 'Draft', color: 'muted' }, sent: { name: 'Sent', color: 'due' }, accepted: { name: 'Accepted', color: 'ok' },
} as const;

const nameOf = (quote: Quote) => quote.client.trim() || 'No name yet';
const textOf = (quote: Quote) =>
  [quote.client, quote.phone, quote.typeName, STATUS[quote.status].name, ...quote.events.filter((e) => e.isOn).map((e) => e.name)].join(' ');

export default function Quotes() {
  const db = useSQLiteContext();
  const [search, setSearch] = useState('');
  const all = useLoadedRows<QuoteRow>(QUOTES)?.map(toQuote);
  const quotes = (all ?? []).filter((quote) => matches(textOf(quote), search));
  const selection = useSelection(quotes.map((quote) => quote.id));
  if (!all) return null;

  const picked = quotes.filter((quote) => selection.has(quote.id));
  const mark = (sent: boolean) => {
    attempt(setQuotesSent(db, selection.selected, sent));
    selection.clear();
  };
  const remove = async () => {
    const yes = await confirm({
      title: `Delete ${countOf(picked.length, 'quote')}?`,
      message: `${someOf(picked.map(nameOf))}. Works made from them stay. This cannot be undone.`, yes: 'Delete',
    });
    if (yes) attempt(deleteRows(db, 'quotes', picked.map((quote) => quote.id)));
  };
  // Accepted quotes keep their status, so the buttons are for the others.
  const actions: SelectAction[] = [
    ...(picked.some((quote) => quote.status === 'draft') ? [{ label: 'Mark as sent', onPress: () => mark(true) }] : []),
    ...(picked.some((quote) => quote.status === 'sent') ? [{ label: 'Mark as draft', onPress: () => mark(false) }] : []),
    { label: 'Delete', danger: true, onPress: () => void remove() },
  ];

  return (
    <TabList
      title="Quotes" right={<Txt size={14} color="muted">{countOf(all.length, 'quote')}</Txt>}
      rows={quotes} selection={selection} actions={actions}
      draw={(quote) => (
        <Card
          style={styles.row}
          {...selection.bind(quote.id, () => router.push({ pathname: '/quote/[id]', params: { id: quote.id } }))}
        >
          <SelectMark selection={selection} id={quote.id} />
          <View style={styles.icon}><Icon name={quote.iconKey} color="primary" /></View>
          <View style={styles.fill}>
            <Txt size={17} w={700}>{nameOf(quote)}</Txt>
            <Txt size={14} color="muted">{quote.typeName}, {showDate(toIso(new Date(quote.createdAt)))}</Txt>
          </View>
          <View style={styles.right}>
            <Txt w={700}>{rupees(quoteTotal(quote))}</Txt>
            <Txt size={13} w={700} color={STATUS[quote.status].color}>{STATUS[quote.status].name}</Txt>
          </View>
        </Card>
      )}
      empty={
        <Txt color="muted" style={styles.none}>{all.length > 0 ? 'Nothing found.' : 'No quotes yet.'}</Txt>
      }
      hint={
        <Txt size={14} color="muted" line={20}>
          Tap + to make a quote. When the client accepts, turn it into a work.
          {quotes.length > 0 && ' Press and hold a quote to select more than one.'}
        </Txt>
      }
      search={all.length > 0 && <SearchField label="Search quotes" value={search} onChange={setSearch} />}
      searchText={search}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  right: { alignItems: 'flex-end' },
  none: { padding: 20, textAlign: 'center' },
});
