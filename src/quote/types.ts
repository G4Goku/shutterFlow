export type QuoteEvent = {
  name: string;
  price: number; // whole rupees
  crewLines: string[];
  isOn: boolean;
};

export type QuoteItem = {
  name: string;
  price: number; // 0 means included
  isOn: boolean;
};

export type Quote = {
  id: string;
  typeId: string;
  typeName: string;
  iconKey: string;
  client: string;
  phone: string | null;
  pdfHeading: string;
  events: QuoteEvent[];
  items: QuoteItem[];
  note: string;
  discount: number;
  status: 'draft' | 'sent' | 'accepted';
  createdAt: string; // ISO date
  workId: string | null;
};

const sumOn = (rows: { price: number; isOn: boolean }[]) =>
  rows.reduce((sum, row) => (row.isOn ? sum + row.price : sum), 0);

export function quoteTotal(quote: Pick<Quote, 'events' | 'items' | 'discount'>) {
  return Math.max(0, sumOn(quote.events) + sumOn(quote.items) - quote.discount);
}

/** 120000 -> 1,20,000 */
export function formatIndian(amount: number) {
  const digits = String(Math.round(Math.abs(amount)));
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (amount < 0 ? '-' : '') + (rest ? `${rest},${last3}` : last3);
}
