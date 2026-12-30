import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Text } from 'react-native-svg';

import { textWidth, type QuoteFont } from './fontWidths';
import { formatIndian, quoteTotal, type Quote } from './types';

const INK = '#261717';
const LEFT = 57;
const RIGHT = 539;
const WIDTH = 595.5;
const HEIGHT = 842.25;
const FAMILY: Record<QuoteFont, string> = { heading: 'Gloock_400Regular', body: 'Poppins_400Regular' };
const FOOTER = '*PACKAGE IS FULLY CUSTOMISABLE AS PER THE NEEDS OF CLIENT';

/**
 * Page 2 of the quote on the screen.
 * The places and sizes are the ones in buildQuotePdf.ts. Change both together.
 */
export function QuotePage({ quote, width }: { quote: Quote; width: number }) {
  const parts: ReactNode[] = [];
  const write = (
    text: string, font: QuoteFont, size: number, y: number,
    { align = 'left', x = LEFT, underline = false }: { align?: 'left' | 'center' | 'right'; x?: number; underline?: boolean } = {},
  ) => {
    const long = textWidth(text, font, size);
    const at = align === 'center' ? WIDTH / 2 : x;
    const start = align === 'center' ? at - long / 2 : align === 'right' ? at - long : at;
    parts.push(
      <Text
        key={parts.length} x={at} y={y} fontSize={size} fontFamily={FAMILY[font]} fill={INK}
        textAnchor={align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'}
      >
        {text}
      </Text>,
    );
    if (underline) {
      const under = y + size * 0.14;
      parts.push(
        <Line key={parts.length} x1={start} x2={start + long} y1={under} y2={under} stroke={INK} strokeWidth={size * 0.05} />,
      );
    }
  };
  const fit = (text: string, font: QuoteFont, size: number, space: number) =>
    Math.min(size, (size * space) / Math.max(1, textWidth(text, font, size)));

  const title = quote.pdfHeading.toUpperCase();
  write(title, 'heading', fit(title, 'heading', 31, 480), 58, { align: 'center', underline: true });

  const events = quote.events.filter((event) => event.isOn);
  const items = quote.items.filter((item) => item.isOn);
  const needed = events.reduce((sum, event) => sum + 46 + 22.5 * event.crewLines.length, 0) + 34 + 24 * items.length;
  const k = Math.min(1, 585 / needed);

  let y = 74;
  for (const event of events) {
    const name = event.name.toUpperCase();
    y += 24 * k;
    write(name, 'heading', fit(name, 'heading', 21 * k, RIGHT - LEFT), y, { underline: true });
    y += 4 * k;
    for (const line of event.crewLines) {
      y += 22.5 * k;
      write(line, 'body', fit(line, 'body', 16.5 * k, RIGHT - LEFT), y);
    }
    y += 18 * k;
  }
  if (items.length > 0) {
    y += 26 * k;
    write('PACKAGE OUTPUT INCLUSIONS', 'heading', 25 * k, y);
    y += 8 * k;
    for (const item of items) {
      y += 24 * k;
      parts.push(<Circle key={parts.length} cx={LEFT + 4} cy={y - 5.5 * k} r={2.6 * k} fill={INK} />);
      write(item.name, 'body', fit(item.name, 'body', 17.5 * k, RIGHT - LEFT - 17), y, { x: LEFT + 17 });
    }
  }

  const note = quote.note.trim().toUpperCase();
  if (note) {
    const r = 15.5;
    parts.push(
      <Path
        key={parts.length} fill="none" stroke={INK} strokeWidth={0.8}
        d={`M ${LEFT + r} 673 H ${RIGHT - r} A ${r} ${r} 0 0 1 ${RIGHT - r} ${673 + 2 * r} H ${LEFT + r} A ${r} ${r} 0 0 1 ${LEFT + r} 673 Z`}
      />,
    );
    write(note, 'body', fit(note, 'body', 13.3, RIGHT - LEFT - 32), 693, { align: 'center' });
  }
  write('TOTAL PACKAGE AMOUNT', 'body', 18.5, 727, { align: 'right', x: RIGHT });
  write(`${formatIndian(quoteTotal(quote))}/-`, 'body', 27, 758, { align: 'right', x: RIGHT });

  const steps = [...FOOTER].map((char) => textWidth(char, 'heading', 8.6) + 2);
  let x = WIDTH / 2 - (steps.reduce((a, b) => a + b, 0) - 2) / 2;
  [...FOOTER].forEach((char, i) => {
    if (char !== ' ') write(char, 'heading', 8.6, 812, { x });
    x += steps[i];
  });

  const size = { width, height: (width * HEIGHT) / WIDTH };
  return (
    <View
      accessible accessibilityRole="image" style={[size, styles.page]}
      accessibilityLabel={`Package page: ${events.map((event) => event.name).join(', ')}. Total ${formatIndian(quoteTotal(quote))} rupees`}
    >
      <Image source={require('@/assets/quote/preview_2.jpg')} style={[StyleSheet.absoluteFill, size]} />
      <Svg {...size} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={StyleSheet.absoluteFill}>{parts}</Svg>
    </View>
  );
}

/** A page of the template that never changes: 1, 3 or 4. */
export function TemplatePage({ page, width }: { page: 1 | 3 | 4; width: number }) {
  const source = {
    1: require('@/assets/quote/preview_1.jpg'), 3: require('@/assets/quote/preview_3.jpg'), 4: require('@/assets/quote/preview_4.jpg'),
  }[page];
  const label = { 1: 'Cover page', 3: 'Terms and conditions page', 4: 'Featured stories and crew page' }[page];
  return (
    <Image source={source} accessibilityLabel={label} style={[{ width, height: (width * HEIGHT) / WIDTH }, styles.page]} />
  );
}

const styles = StyleSheet.create({ page: { borderRadius: 6, overflow: 'hidden' } });
