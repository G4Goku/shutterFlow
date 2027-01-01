import { Gloock_400Regular } from '@expo-google-fonts/gloock/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SheetHost } from '@/components/FormSheet';
import { DB_NAME, openStorage } from '@/data/db';
import { colors } from '@/theme/colors';

SplashScreen.preventAutoHideAsync();

/** Keeps the splash screen up until the fonts and the database are ready. */
function HideSplash() {
  useEffect(() => SplashScreen.hide(), []);
  return null;
}

export default function RootLayout() {
  // Gloock and Poppins are the fonts of the quote, for its preview.
  const [loaded, failed] = useFonts({
    Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold, Gloock_400Regular, Poppins_400Regular,
  });
  if (!loaded && !failed) return null;
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={openStorage} options={{ enableChangeListener: true }}>
      <StatusBar style="light" />
      <GestureHandlerRootView>
        <SheetHost>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
        </SheetHost>
      </GestureHandlerRootView>
      <HideSplash />
    </SQLiteProvider>
  );
}
