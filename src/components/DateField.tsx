import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';

import { fromIso, showDate, toIso } from '@/data/dates';
import { colors } from '@/theme/colors';

import { styles } from './Field';
import { Icon } from './Icon';
import { Txt } from './Txt';

type Props = { label: string; value: string; onChange: (iso: string) => void };

/** Opens the phone's own calendar. "value" is 2027-01-09, or empty. */
export function DateField({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const date = value ? fromIso(value) : new Date();

  const press = () => {
    Keyboard.dismiss();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: date, mode: 'date', onValueChange: (_, picked) => onChange(toIso(picked)) });
    } else {
      if (!open && !value) onChange(toIso(date));
      setOpen(!open);
    }
  };

  return (
    <View style={styles.field}>
      <Txt size={14} w={600}>{label}</Txt>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${label}, ${value ? showDate(value) : 'not set'}`} onPress={press}
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }]}
      >
        <Txt size={15} color={value ? 'ink' : 'muted'} numberOfLines={1} style={{ flexShrink: 1 }}>
          {value ? showDate(value) : 'Pick a date'}
        </Txt>
        <Icon name="calendar" size={18} color="muted" />
      </Pressable>
      {open && (
        <DateTimePicker
          value={date} mode="date" display="inline" themeVariant="dark" accentColor={colors.primary}
          onValueChange={(_, picked) => {
            onChange(toIso(picked));
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}
