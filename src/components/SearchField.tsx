import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/colors';

import { Input } from './Field';
import { Icon } from './Icon';

/** The search box at the top of a list. */
export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <View style={styles.box}>
      <Icon name="search" size={20} color="muted" />
      <Input
        label={label} placeholder={label} value={value} onChangeText={onChange} style={styles.input}
        autoCapitalize="none" autoCorrect={false} returnKeyType="search"
      />
      {!!value && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChange('')} style={styles.clear}>
          <View><Icon name="close" size={18} color="muted" /></View>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 50, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line,
    borderRadius: 14, backgroundColor: colors.card,
  },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 10, borderWidth: 0, backgroundColor: 'transparent' },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
