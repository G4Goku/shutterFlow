import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { buildQuotePdf } from './buildQuotePdf';
import type { Quote } from './types';

async function readAsset(module: number) {
  const asset = await Asset.fromModule(module).downloadAsync();
  if (!asset.localUri) throw new Error('A quote file is missing from the app.');
  return new File(asset.localUri).bytes();
}

function fileName(quote: Quote) {
  const client = quote.client.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  return `Quote_${client || 'client'}.pdf`;
}

/** Makes the PDF and keeps it in the app's temporary folder. */
export async function createQuoteFile(quote: Quote) {
  const [template, headingFont, bodyFont] = await Promise.all([
    readAsset(require('@/assets/quote/quote_template.pdf')),
    readAsset(require('@expo-google-fonts/gloock/400Regular/Gloock_400Regular.ttf')),
    readAsset(require('@expo-google-fonts/poppins/400Regular/Poppins_400Regular.ttf')),
  ]);
  const bytes = await buildQuotePdf(quote, { template, headingFont, bodyFont });
  const file = new File(Paths.cache, fileName(quote));
  file.create({ overwrite: true });
  await file.write(bytes);
  return file;
}

/** WhatsApp, email and other apps. On iPhone this also offers Save to Files. */
export async function shareQuote(quote: Quote) {
  const file = await createQuoteFile(quote);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}

/**
 * Saves the PDF into a folder the user picks on the phone.
 * Android does not allow the main Downloads folder itself, so pick or make
 * a folder inside it, such as Downloads/Quotes.
 * Gives the name of the folder, or nothing when the user closed the folder picker.
 */
export async function downloadQuote(quote: Quote) {
  if (Platform.OS !== 'android') {
    await shareQuote(quote);
    return undefined;
  }
  const file = await createQuoteFile(quote);
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return undefined;
    throw error;
  }
  const saved = folder.createFile(fileName(quote), 'application/pdf');
  await saved.write(await file.bytes());
  return folder.name;
}
