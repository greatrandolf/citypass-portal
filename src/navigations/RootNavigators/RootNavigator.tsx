import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';

import { QueryProvider } from '@packages/tanstack/query';

import { WebThemeSync } from '@/components/web-theme-sync';
import { MODULE_ENABLED } from '@/constants/modules';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { useTheme, useThemeName } from '@/hooks/use-theme';
import { ThemePreferenceProvider, useThemePreference } from '@/hooks/use-theme-preference';
import { hasRole } from '@/utils/roles';

import { APP_FONTS } from './fonts';
import { RestoringScreen } from './RestoringScreen';

// Keep the native splash up until fonts are loaded and the session is restored.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

function useNavigationTheme(): Theme {
  const name = useThemeName();
  const t = useTheme();
  return useMemo(() => {
    const base = name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: t.primary,
        background: t.background,
        card: t.surfaceContainerLowest,
        text: t.onSurface,
        border: t.outlineVariant,
        notification: t.error,
      },
    };
  }, [name, t]);
}

function RootStack({ fontsReady }: { fontsReady: boolean }) {
  const { status, session } = useAuth();
  const navTheme = useNavigationTheme();
  const { loaded: preferenceLoaded, resolved } = useThemePreference();
  // Wait for the stored display preference too, so the portal does not paint in the wrong palette.
  const ready = fontsReady && status !== 'restoring' && preferenceLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  return (
    <ThemeProvider value={navTheme}>
      <WebThemeSync />
      {/* Native only (a no-op on web): light status-bar content on the dark palette. */}
      <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      {ready ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: navTheme.colors.background } }}>
          {/* `/` redirects by role (LandingRedirect); the outermost failing guard picks the redirect. */}
          <Stack.Screen name="index" />
          {/* Open to everyone: a signed-in visitor is told to sign out first. */}
          <Stack.Screen name="activate" />
          {/* Open to everyone: the page a card's QR opens. */}
          <Stack.Screen name="v" />
          <Stack.Protected guard={status === 'signed-out'} redirectTo="/">
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'signed-in'} redirectTo="/login">
            <Stack.Protected guard={hasRole(session?.roles, 'officer')} redirectTo="/home">
              <Stack.Screen name="(vendors)" />
            </Stack.Protected>
            <Stack.Protected guard={hasRole(session?.roles, 'admin')} redirectTo="/home">
              <Stack.Screen name="(accounts)" />
            </Stack.Protected>
            {/*
              While the Street Sweepers module is switched off (`@/constants/modules`) nobody passes, and
              `/` (LandingRedirect) sends the user to their own landing page; while on, as before.
            */}
            <Stack.Protected
              guard={MODULE_ENABLED.streetSweeper && hasRole(session?.roles, 'streetSweeper')}
              redirectTo={MODULE_ENABLED.streetSweeper ? '/home' : '/'}>
              <Stack.Screen name="(sweepers)" />
            </Stack.Protected>
            <Stack.Screen name="(home)" />
            <Stack.Screen name="(settings)" />
          </Stack.Protected>
        </Stack>
      ) : (
        <RestoringScreen />
      )}
    </ThemeProvider>
  );
}

/** Root navigator: fonts, splash, providers, and the auth guards for each route group. */
export function RootNavigator() {
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  return (
    // Above auth: the display preference is per device and applies to the login screen too.
    <ThemePreferenceProvider>
      <QueryProvider>
        <AuthProvider>
          {/* A font load error falls back to system fonts rather than blocking the app. */}
          <RootStack fontsReady={fontsLoaded || !!fontError} />
        </AuthProvider>
      </QueryProvider>
    </ThemePreferenceProvider>
  );
}
