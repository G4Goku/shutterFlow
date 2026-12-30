// Lets Node run the app's data code: finds "@/..." files and swaps the phone-only packages for small stand-ins.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = new URL('../src/', import.meta.url);
const stand = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const stands = {
  'expo-crypto': stand('export const randomUUID = () => globalThis.crypto.randomUUID();'),
  'expo-sqlite': stand('export const addDatabaseChangeListener = () => ({ remove() {} }); export const useSQLiteContext = () => null;'),
};

registerHooks({
  resolve(specifier, context, next) {
    if (stands[specifier]) return { url: stands[specifier], shortCircuit: true };
    const base = specifier.startsWith('@/') ? new URL(specifier.slice(2), src)
      : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? new URL(specifier, context.parentURL)
      : null;
    if (base) {
      const path = fileURLToPath(base);
      if (existsSync(`${path}.ts`)) return next(pathToFileURL(`${path}.ts`).href, context);
    }
    return next(specifier, context);
  },
});
