import { type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Shown in place of the whole app when it crashes after the first screen appeared (`expo-updates`
 * already rolls back an update that crashes before that). It sits outside `BudgetProvider`, so it
 * must not use `useBudget()`.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  // A crash before the splash overlay finished would leave this screen hidden behind it.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  /** Loads a newer update if one was published (the fix), otherwise restarts the app. */
  const tryAgain = async () => {
    setBusy(true);
    // Development builds and Expo Go don't use expo-updates: just render the app again.
    if (!Updates.isEnabled) {
      setBusy(false);
      retry();
      return;
    }
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) await Updates.fetchUpdateAsync();
    } catch {
      // Offline, or the update server failed: restarting may still help.
    }
    try {
      await Updates.reloadAsync();
    } catch {
      setBusy(false);
      retry();
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.body}>
        <ThemedText type="subtitle">Something went wrong</ThemedText>
        <ThemedText themeColor="textSecondary">
          The app ran into a problem. Your data is still saved on this phone. Try again: if a fix has been published, it
          is downloaded first.
        </ThemedText>
        <Button label={busy ? 'Trying again…' : 'Try again'} onPress={tryAgain} disabled={busy} />
        <ThemedText type="small" themeColor="textSecondary">
          {error.message}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  body: {
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
