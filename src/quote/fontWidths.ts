import widths from './fontWidths.json';

/** Letter widths of the two quote fonts, for a size of 1000. Made from the font files. */
const tables = widths as { heading: Record<string, number>; body: Record<string, number> };

export type QuoteFont = keyof typeof tables;

export const textWidth = (text: string, font: QuoteFont, size: number) =>
  ([...text].reduce((sum, char) => sum + (tables[font][char] ?? 600), 0) * size) / 1000;

/** Letters the quote fonts do not have, like Malayalam or emoji. They would print as empty boxes. */
export const missingLetters = (text: string) =>
  [...new Set([...text])].filter((char) => char.trim() && (!tables.heading[char] || !tables.body[char]));
