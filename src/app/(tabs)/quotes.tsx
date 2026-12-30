import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { showDate, toIso } from '@/data/dates';
import { useLoadedRows } from '@/data/db';
import { QUOTES, toQuote, type QuoteRow } from '@/data/rows';
import { rupees } from '@/data/totals';
import { quoteTotal } from '@/quote/types';
import { colors } from '@/theme/colors';

const STATUS = {
  draft: { name: 'Draft', color: 'muted' }, sent: { name: 'Sent', color: 'due' }, accepted: { name: 'Accepted', color: 'ok' },
} as const;

export default function Quotes() {
  const rows = useLoadedRows<QuoteRow>(QUOTES);
  if (!rows) return null;
  return (
    <Screen
      tab title="Quotes"
      right={<Txt size={14} color="muted">{rows.length === 1 ? '1 quote' : `${rows.length} quotes`}</Txt>}
    >
      <View style={styles.list}>
        {rows.map(toQuote).map((quote) => (
          <Card
            key={quote.id} style={styles.row}
            onPress={() => router.push({ pathname: '/quote/[id]', params: { id: quote.id } })}
          >
            <View style={styles.icon}><Icon name={quote.iconKey} color="primary" /></View>
            <View style={styles.fill}>
              <Txt size={17} w={700}>{quote.client.trim() || 'No name yet'}</Txt>
              <Txt size={14} color="muted">{quote.typeName}, {showDate(toIso(new Date(quote.createdAt)))}</Txt>
            </View>
            <View style={styles.right}>
              <Txt w={700}>{rupees(quoteTotal(quote))}</Txt>
              <Txt size={13} w={700} color={STATUS[quote.status].color}>{STATUS[quote.status].name}</Txt>
            </View>
          </Card>
        ))}
      </View>
      <Txt size={14} color="muted" line={20}>
        Tap + to make a quote. When the client accepts, turn it into a work.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center',
  },
  fill: { flex: 1 },
  right: { alignItems: 'flex-end' },
});
