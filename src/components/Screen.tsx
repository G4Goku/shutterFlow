import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/colors';

import { RoundButton } from './PillButton';
import { SelectActions, SelectHeader, type SelectAction, type Selection } from './Selection';
import { Txt } from './Txt';

/** Room the floating bar needs below the last row. */
export const BAR_SPACE = 104;

type Props = {
  title: string; sub?: string; right?: ReactNode; footer?: ReactNode; children?: ReactNode;
  /** A tab has a bigger title, no back button, and room for the bottom bar. */
  tab?: boolean;
  /** For a list with rows to select. While selecting, the actions take the place of the footer. */
  selection?: Selection; actions?: SelectAction[];
};

/** With "sub", it is the first screen of the app, so the logo stands in front. */
export function TabTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={styles.tabTitle}>
      {!!sub && <Logo size={52} />}
      <View style={styles.titles}>
        <Txt accessibilityRole="header" size={sub ? 23 : 28} line={sub ? 28 : 36} w={800}>{title}</Txt>
        {!!sub && <Txt size={14} color="muted">{sub}</Txt>}
      </View>
      {right}
    </View>
  );
}

export function Logo({ size }: { size: number }) {
  return <Image source={require('@/assets/images/logo.png')} accessible={false} style={{ width: size, height: size }} />;
}

export function Screen({ title, sub, right, footer, children, tab, selection, actions = [] }: Props) {
  const insets = useSafeAreaInsets();
  const selecting = !!selection?.active;
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + 16, paddingBottom: 24 + (tab ? BAR_SPACE + insets.bottom : footer ? 0 : insets.bottom) },
        ]}
      >
        {tab ? <TabTitle title={title} right={right} /> : (
          <View style={styles.head}>
            <RoundButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            <View style={styles.titles}>
              <Txt accessibilityRole="header" size={23} line={28} w={800} numberOfLines={2}>{title}</Txt>
              {!!sub && <Txt size={14} color="muted">{sub}</Txt>}
            </View>
            {right}
          </View>
        )}
        {children}
      </ScrollView>
      {footer && !selecting && (
        <View style={[styles.footer, { paddingBottom: Math.max(20, insets.bottom + 8) }]}>{footer}</View>
      )}
      {selecting && <SelectHeader selection={selection} />}
      {selecting && <SelectActions actions={actions} />}
    </KeyboardAvoidingView>
  );
}

export function Section({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt accessibilityRole="header" size={17} w={700} style={styles.shrink}>{title}</Txt>
      {right}
    </View>
  );
}

/** What is wrong with the form, or worth knowing. Read out by TalkBack when it appears. */
export function ErrorLine({ text }: { text: string }) {
  if (!text) return null;
  return <Txt accessibilityLiveRegion="polite" size={14} w={600} color="due">{text}</Txt>;
}

/** Total on the left, button on the right. */
export function TotalFooter({ label, total, children }: { label: string; total: string; children: ReactNode }) {
  return (
    <View style={styles.total}>
      <View style={styles.shrink}>
        <Txt size={13} color="muted">{label}</Txt>
        <Txt size={25} line={32} w={800} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{total}</Txt>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, paddingHorizontal: 20, gap: 16 },
  tabTitle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  titles: { flex: 1 },
  section: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  shrink: { flexShrink: 1 },
  footer: { paddingTop: 12, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
});
