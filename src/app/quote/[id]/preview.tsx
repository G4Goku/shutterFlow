import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { confirm, notify, reasonOf } from '@/components/FormSheet';
import { LinkButton, PillButton } from '@/components/PillButton';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useLoadedRows } from '@/data/db';
import { setQuotesSent } from '@/data/repository';
import { QUOTE, toQuote, type QuoteRow } from '@/data/rows';
import { rupees } from '@/data/totals';
import { missingLetters } from '@/quote/fontWidths';
import { downloadQuote, shareQuote } from '@/quote/quoteFile';
import { QuotePage, TemplatePage } from '@/quote/QuotePage';
import { quoteTotal, type Quote } from '@/quote/types';

/** All the text that is written with the template's own fonts. */
const printed = (quote: Quote) => [
  quote.pdfHeading, quote.note,
  ...quote.events.filter((event) => event.isOn).flatMap((event) => [event.name, ...event.crewLines]),
  ...quote.items.filter((item) => item.isOn).map((item) => item.name),
].join('');

export default function Preview() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const row = useLoadedRows<QuoteRow>(QUOTE, [id])?.[0];
  const width = Math.min(useWindowDimensions().width - 40, 560);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!row) return <Screen title="Quote PDF" />;
  const quote = toQuote(row);
  const missing = missingLetters(printed(quote));

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await job();
    } catch (error) {
      notify('Not done', reasonOf(error));
    } finally {
      setBusy(false);
    }
  };
  const download = () => run(async () => {
    const folder = await downloadQuote(quote);
    if (folder) setMessage(`Saved in ${folder}.`);
  });
  const share = () => run(async () => {
    await shareQuote(quote);
    if (quote.status !== 'draft') return;
    const yes = await confirm({ title: 'Mark as sent?', message: 'The quote list will show it as sent.', yes: 'Mark as sent', no: 'Not yet', danger: false });
    if (yes) await setQuotesSent(db, [id], true);
  });

  return (
    <Screen
      title="Quote PDF" sub={`${quote.client.trim()}, ${rupees(quoteTotal(quote))}`}
      footer={
        <View>
          {!!message && <Txt size={14} color="ok" accessibilityLiveRegion="polite" style={styles.message}>{message}</Txt>}
          <View style={styles.buttons}>
            <PillButton kind="quiet" label="Share" disabled={busy} style={styles.half} onPress={() => void share()} />
            <PillButton
              label={busy ? 'Working...' : 'Download PDF'} disabled={busy} style={styles.half} onPress={() => void download()}
            />
          </View>
          {quote.workId ? (
            <LinkButton
              center label="Open the work"
              onPress={() => router.push({ pathname: '/work/[id]', params: { id: quote.workId ?? '' } })}
            />
          ) : (
            <LinkButton
              center label="Client accepted? Turn into work"
              onPress={() => router.push({ pathname: '/work/new', params: { quote: id } })}
            />
          )}
        </View>
      }
    >
      {missing.length > 0 && (
        <Txt size={14} w={600} color="due" line={20}>
          The fonts in your template cannot print: {missing.slice(0, 12).join(' ')}. Go back and type those words in English.
        </Txt>
      )}
      <TemplatePage page={1} width={width} />
      <QuotePage quote={quote} width={width} />
      <TemplatePage page={3} width={width} />
      <TemplatePage page={4} width={width} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 12 },
  message: { paddingBottom: 8 },
});
