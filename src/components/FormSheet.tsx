import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toAmount } from '@/data/totals';
import { colors } from '@/theme/colors';

import { Choices } from './ChoicePill';
import { DateField } from './DateField';
import { MoneyField, TextField } from './Field';
import { PillButton, RoundButton } from './PillButton';
import { ErrorLine } from './Screen';
import { Txt } from './Txt';

/**
 * The bottom sheets of the app, opened from anywhere:
 *   openForm({ title, fields, onSave })     "Add" and "Edit" forms
 *   openMenu(title, actions)                the three-dots menus
 *   openSheet(title, draw)                  something to read, like a day of the calendar
 *   await confirm({ title, message, yes })  before deleting
 * They are drawn above the screens in the same window, so the keyboard and back button work as usual.
 */

export type FormValues = Record<string, string>;
export type FormField = {
  key: string; label: string; placeholder?: string; optional?: boolean;
  kind?: 'text' | 'money' | 'date' | 'phone' | 'choice'; options?: string[];
  /** For a date: something to know about the day that is picked. It does not stop the save. */
  note?: (value: string) => string | undefined;
};
export type FormProps = {
  title: string; message?: string; fields: FormField[]; initial?: FormValues; saveLabel?: string;
  /** Throw an Error to keep the sheet open and show its message. */
  onSave: (values: FormValues) => Promise<unknown> | void;
  onDelete?: () => void; deleteLabel?: string;
};
export type MenuAction = { label: string; onPress: () => void; danger?: boolean };

type Sheet = { id: number; node: ReactNode; onClose?: () => void; easyClose: boolean };

let sheets: Sheet[] = [];
let lastId = 0;
const listeners = new Set<() => void>();
const change = (next: Sheet[]) => {
  sheets = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function close(id: number) {
  const sheet = sheets.find((entry) => entry.id === id);
  change(sheets.filter((entry) => entry.id !== id));
  sheet?.onClose?.();
}

function open(draw: (close: () => void) => ReactNode, easyClose: boolean, onClose?: () => void) {
  Keyboard.dismiss();
  const id = ++lastId;
  change([...sheets, { id, node: draw(() => close(id)), onClose, easyClose }]);
}

export const openForm = (form: FormProps) => open((done) => <Form {...form} close={done} />, false);

export const openMenu = (title: string, actions: MenuAction[]) =>
  open((done) => (
    <View style={styles.body}>
      <SheetTitle title={title} close={done} />
      {actions.map((action) => (
        <PillButton
          key={action.label} label={action.label} kind={action.danger ? 'danger' : 'quiet'}
          onPress={() => {
            done();
            action.onPress();
          }}
        />
      ))}
    </View>
  ), true);

/** A sheet to read from. What is in it can call "close". */
export const openSheet = (title: string, draw: (close: () => void) => ReactNode) =>
  open((done) => (
    <ScrollView contentContainerStyle={styles.body}>
      <SheetTitle title={title} close={done} />
      {draw(done)}
    </ScrollView>
  ), true);

export function confirm({ title, message, yes, no = 'Cancel', danger = true }: {
  title: string; message?: string; yes: string; no?: string; danger?: boolean;
}) {
  return new Promise<boolean>((resolve) => {
    let answer = false;
    open((done) => (
      <View style={styles.body}>
        <SheetTitle title={title} />
        {!!message && <Txt size={15} color="muted" line={22}>{message}</Txt>}
        <View style={styles.buttons}>
          <PillButton label={no} kind="outline" style={styles.half} onPress={done} />
          <PillButton
            label={yes} kind={danger ? 'danger' : 'main'} style={styles.half}
            onPress={() => {
              answer = true;
              done();
            }}
          />
        </View>
      </View>
    ), true, () => resolve(answer));
  });
}

export const notify = (title: string, message?: string) =>
  open((done) => (
    <View style={styles.body}>
      <SheetTitle title={title} />
      {!!message && <Txt size={15} color="muted" line={22}>{message}</Txt>}
      <PillButton label="OK" onPress={done} />
    </View>
  ), true);

export const reasonOf = (error: unknown) => (error instanceof Error ? error.message : 'Please try again.');

/** For a save started by a single tap: says so if it fails. */
export function attempt(job: Promise<unknown>) {
  job.catch((error) => notify('Not saved', reasonOf(error)));
}

function SheetTitle({ title, close: done }: { title: string; close?: () => void }) {
  return (
    <View style={styles.title}>
      <Txt accessibilityRole="header" size={20} w={800} style={styles.shrink}>{title}</Txt>
      {done && <RoundButton icon="close" label="Close" onPress={done} />}
    </View>
  );
}

function Form({
  title, message, fields, initial = {}, saveLabel = 'Save', onSave, onDelete, deleteLabel = 'Delete', close: done,
}: FormProps & { close: () => void }) {
  const [values, setValues] = useState<FormValues>(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const missing = fields.find((field) => !field.optional && !values[field.key]?.trim());
    if (missing) return setError(`Fill in: ${missing.label}`);
    setBusy(true);
    try {
      await onSave(values);
      done();
    } catch (problem) {
      setError(reasonOf(problem));
      setBusy(false);
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <SheetTitle title={title} close={done} />
      {!!message && <Txt size={15} color="muted" line={22}>{message}</Txt>}
      {fields.map(({ key, label, placeholder, kind = 'text', options = [], note }) => {
        const value = values[key] ?? '';
        const set = (next: string) => {
          setError('');
          setValues((old) => ({ ...old, [key]: next }));
        };
        if (kind === 'date') {
          return (
            <View key={key} style={styles.choice}>
              <DateField label={label} value={value} onChange={set} />
              <ErrorLine text={note?.(value) ?? ''} />
            </View>
          );
        }
        if (kind === 'money') {
          return (
            <MoneyField
              key={key} label={label} placeholder={placeholder} value={toAmount(value)}
              onChange={(amount) => set(amount ? String(amount) : '')}
            />
          );
        }
        if (kind === 'choice') {
          return (
            <View key={key} style={styles.choice}>
              <Txt size={14} w={600}>{label}</Txt>
              <Choices options={options} value={value} onPick={set} />
            </View>
          );
        }
        return (
          <TextField
            key={key} label={label} placeholder={placeholder} value={value} onChangeText={set}
            keyboardType={kind === 'phone' ? 'phone-pad' : 'default'}
            autoCapitalize={kind === 'phone' ? 'none' : 'sentences'}
          />
        );
      })}
      <ErrorLine text={error} />
      <PillButton label={saveLabel} disabled={busy} onPress={() => void save()} />
      {onDelete && (
        <PillButton
          label={deleteLabel} kind="danger" disabled={busy}
          onPress={() => {
            done();
            onDelete();
          }}
        />
      )}
    </ScrollView>
  );
}

/** Goes around the whole app, once, in the root layout. */
export function SheetHost({ children }: { children: ReactNode }) {
  const open = useSyncExternalStore(subscribe, () => sheets, () => sheets);
  const insets = useSafeAreaInsets();
  const top = open.at(-1);

  useEffect(() => {
    if (!top) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close(top.id);
      return true;
    });
    return () => sub.remove();
  }, [top]);

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        importantForAccessibility={top ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={!!top}
      >
        {children}
      </View>
      {open.map((sheet) => (
        <Animated.View key={sheet.id} entering={FadeIn.duration(160)} style={[StyleSheet.absoluteFill, styles.dim]}>
          <KeyboardAvoidingView behavior="padding" style={styles.fill}>
            <Pressable
              accessible={false} style={styles.fill}
              onPress={() => (sheet.easyClose ? close(sheet.id) : Keyboard.dismiss())}
            />
            <Animated.View
              entering={SlideInDown.duration(220)} accessibilityViewIsModal
              style={[styles.sheet, { paddingBottom: insets.bottom, marginTop: insets.top + 24 }]}
            >
              {sheet.node}
            </Animated.View>
          </KeyboardAvoidingView>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: 'rgba(14, 8, 7, 0.65)' },
  sheet: {
    flexShrink: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 2, borderTopColor: colors.primary,
    backgroundColor: colors.bg,
  },
  body: { paddingTop: 22, paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  title: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  shrink: { flexShrink: 1 },
  choice: { gap: 6 },
  buttons: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
