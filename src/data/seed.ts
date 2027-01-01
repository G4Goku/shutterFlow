import type { QuoteEvent, QuoteItem } from '@/quote/types';

const event = (name: string): QuoteEvent => ({
  name,
  price: 0, // set your real prices in Settings, Work types
  crewLines: ['One Traditional Photographer'],
  isOn: true,
});
const included = (name: string): QuoteItem => ({ name, price: 0, isOn: true });

function type(id: string, name: string, iconKey: string, events: string[], items: string[]) {
  return {
    id, name, iconKey, items,
    events: events.map(event),
    quoteItems: items.map(included),
    pdfHeading: name,
    quoteNote: '',
  };
}

export const workTypeSeed = [
  {
    ...type('wedding', 'Wedding', 'rings',
      ['Save the date', 'Pre-wedding', 'Wedding eve', 'Wedding day', 'Reception'],
      ['Save the date poster', 'Pre-wedding photos', 'Wedding album', 'Wedding film', 'Highlight reel']),
    pdfHeading: 'Bride side',
    quoteNote: 'Prewedding photo complimentary (any one style)',
    quoteItems: [
      'Premium Album 30 Leaves x1 (60 pages)', 'Premium Album Box', 'Mini book album (Complimentary)',
      'Cinematic Full video', 'Cinematic Highlight Video', 'Reels or shorts for social media',
      'Edited main images', 'Full raw photos will be given',
    ].map(included),
  },
  type('baptism', 'Baptism', 'drop', ['Church ceremony', 'Family portraits', 'Reception'], ['Edited photos', 'Photo album']),
  type('baby', 'Baby shower', 'heart', ['Maternity shoot', 'Ceremony'], ['Edited photos', 'Short video']),
  type('birthday', 'Birthday', 'cake', ['Cake cutting', 'Party'], ['Edited photos']),
  type('engagement', 'Engagement', 'gem', ['Couple shoot', 'Ring ceremony'], ['Edited photos', 'Highlight reel']),
];
