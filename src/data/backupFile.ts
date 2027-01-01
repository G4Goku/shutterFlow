import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import { makeBackup, readBackup } from './backup';
import { today } from './dates';
import { setLastBackup } from './repository';

/** Makes the file and opens the share sheet, to keep it in Drive, email or WhatsApp. */
export async function exportBackup(db: SQLiteDatabase) {
  const text = await makeBackup(db);
  const file = new File(Paths.cache, `ZF_ADMIN_backup_${today()}.json`);
  file.create({ overwrite: true });
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  await setLastBackup(db, today());
}

/** Lets the user pick a file and checks it. Returns nothing when the picker is closed. */
export async function pickBackup() {
  // Some file apps do not know .json files, so every type can be picked and the content is checked.
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return undefined;
  const [asset] = picked.assets;
  // Only a browser gives the file itself.
  return readBackup(await (asset.file ?? new File(asset.uri)).text());
}
