import { PDFDocument, rgb, type PDFFont } from '@cantoo/pdf-lib';
import fontkit from '@pdf-lib/fontkit';

import { formatIndian, quoteTotal, type Quote } from './types';

export type QuoteFiles = {
  template: Uint8Array;
  headingFont: Uint8Array;
  bodyFont: Uint8Array;
};

const INK = rgb(0x26 / 255, 0x17 / 255, 0x17 / 255);
const LEFT = 57;
const RIGHT = 539;

/**
 * Opens the real template and writes the package on its empty page 2.
 * Pages 1, 3 and 4, and every link on them, are left as they are.
 */
export async function buildQuotePdf(quote: Quote, files: QuoteFiles) {
  const pdf = await PDFDocument.load(files.template);
  pdf.registerFontkit(fontkit);
  const heading = await pdf.embedFont(files.headingFont);
  const body = await pdf.embedFont(files.bodyFont);
  pdf.setTitle(`Quote for ${quote.client}`);

  const page = pdf.getPage(1);
  const box = page.getMediaBox();
  // Measure from the top of the page, as in a design tool.
  const fromTop = (y: number) => box.y + box.height - y;
  const middle = box.x + box.width / 2;

  const write = (
    text: string,
    font: PDFFont,
    size: number,
    y: number,
    options: { align?: 'left' | 'center' | 'right'; x?: number; underline?: boolean } = {},
  ) => {
    const { align = 'left', x = LEFT, underline = false } = options;
    const width = font.widthOfTextAtSize(text, size);
    const start = align === 'center' ? middle - width / 2 : align === 'right' ? x - width : x;
    page.drawText(text, { x: start, y: fromTop(y), size, font, color: INK });
    if (underline) {
      page.drawLine({
        start: { x: start, y: fromTop(y + size * 0.14) },
        end: { x: start + width, y: fromTop(y + size * 0.14) },
        thickness: size * 0.05,
        color: INK,
      });
    }
  };

  /** Makes one line of text small enough for the space it has. */
  const fit = (text: string, font: PDFFont, size: number, maxWidth: number) =>
    Math.min(size, (size * maxWidth) / Math.max(1, font.widthOfTextAtSize(text, size)));

  const title = quote.pdfHeading.toUpperCase();
  write(title, heading, fit(title, heading, 31, 480), 58, { align: 'center', underline: true });

  const events = quote.events.filter((event) => event.isOn);
  const items = quote.items.filter((item) => item.isOn);

  // Shrink everything together when the list is long, so it stays on one page.
  const needed =
    events.reduce((sum, event) => sum + 46 + 22.5 * event.crewLines.length, 0) +
    34 +
    24 * items.length;
  const k = Math.min(1, 585 / needed);

  let y = 74;
  for (const event of events) {
    const name = event.name.toUpperCase();
    y += 24 * k;
    write(name, heading, fit(name, heading, 21 * k, RIGHT - LEFT), y, { underline: true });
    y += 4 * k;
    for (const line of event.crewLines) {
      y += 22.5 * k;
      write(line, body, fit(line, body, 16.5 * k, RIGHT - LEFT), y);
    }
    y += 18 * k;
  }

  if (items.length > 0) {
    y += 26 * k;
    write('PACKAGE OUTPUT INCLUSIONS', heading, 25 * k, y);
    y += 8 * k;
    for (const item of items) {
      y += 24 * k;
      page.drawCircle({ x: LEFT + 4, y: fromTop(y - 5.5 * k), size: 2.6 * k, color: INK });
      write(item.name, body, fit(item.name, body, 17.5 * k, RIGHT - LEFT - 17), y, { x: LEFT + 17 });
    }
  }

  const note = quote.note.trim().toUpperCase();
  if (note) {
    const r = 15.5;
    const w = RIGHT - LEFT;
    page.drawSvgPath(
      `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w - r} ${2 * r} H ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
      { x: LEFT, y: fromTop(673), borderColor: INK, borderWidth: 0.8 },
    );
    write(note, body, fit(note, body, 13.3, w - 32), 693, { align: 'center' });
  }

  write('TOTAL PACKAGE AMOUNT', body, 18.5, 727, { align: 'right', x: RIGHT });
  write(`${formatIndian(quoteTotal(quote))}/-`, body, 27, 758, { align: 'right', x: RIGHT });

  // Small spaced footer: placed letter by letter to match the template.
  const footer = '*PACKAGE IS FULLY CUSTOMISABLE AS PER THE NEEDS OF CLIENT';
  const gap = 2;
  const footerSize = 8.6;
  const widths = [...footer].map((char) => heading.widthOfTextAtSize(char, footerSize) + gap);
  let x = middle - (widths.reduce((a, b) => a + b, 0) - gap) / 2;
  [...footer].forEach((char, i) => {
    if (char !== ' ') page.drawText(char, { x, y: fromTop(812), size: footerSize, font: heading, color: INK });
    x += widths[i];
  });

  return pdf.save();
}
