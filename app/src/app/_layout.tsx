import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors, Display, DisplayFonts } from '@/constants/theme';
import { queryClient } from '@/data';
import { AppStateProvider, useT } from '@/i18n';

function Routes() {
  const t = useT();
  const dark = useColorScheme() === 'dark';
  const c = dark ? Colors.dark : Colors.light;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: c.bg, card: c.bg, text: c.ink, border: c.bg, primary: c.ink },
      }}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: c.ink,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.bg },
          headerTitleStyle: { fontFamily: Display.bold, fontSize: 20 },
          contentStyle: { backgroundColor: c.bg },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="venue/[id]" options={{ title: '' }} />
        <Stack.Screen name="book" options={{ title: t('confirm_title') }} />
        <Stack.Screen name="booking/[id]" options={{ title: t('booking_title') }} />
        <Stack.Screen name="sign-in" options={{ title: t('sign_in'), presentation: 'modal' }} />
        <Stack.Screen name="owner/venue-form" options={{ title: t('venue_form_title') }} />
        <Stack.Screen name="owner/pitch-form" options={{ title: t('pitch_form_title') }} />
        <Stack.Screen name="owner/manual" options={{ title: t('manual_title') }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // Text falls back to the system face until the display font is in; nothing is blocked on it.
  useFonts(DisplayFonts);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppStateProvider>
          <Routes />
        </AppStateProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
