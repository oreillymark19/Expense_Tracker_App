import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/bricolage-grotesque';
import { DarkTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { ErrorScreen } from '@/components/error-screen';
import { SavingsCelebration } from '@/components/savings-celebration';
import { Colors } from '@/constants/theme';
import { BudgetProvider } from '@/state/budget-context';

SplashScreen.preventAutoHideAsync();

/** Catches a crash anywhere in the app, this layout and `BudgetProvider` included. */
export { ErrorScreen as ErrorBoundary };

const colors = Colors.dark;
const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.backgroundElement,
    text: colors.text,
    border: colors.border,
  },
};

export default function TabLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });
  // The splash screen stays up until the fonts are ready (or failed, falling back to the system font).
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <BudgetProvider>
        <AnimatedSplashOverlay />
        <AppTabs />
        <SavingsCelebration />
      </BudgetProvider>
    </ThemeProvider>
  );
}
