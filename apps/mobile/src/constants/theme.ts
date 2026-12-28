/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * "Dusk": deep indigo surfaces with three bright colors, each with one meaning. Marigold is for
 * actions, mint for money kept, coral for money gone over.
 */
const dusk = {
  text: '#F5F3FF',
  background: '#0F0D26',
  backgroundElement: '#1B1842',
  backgroundSelected: '#272259',
  textSecondary: '#A9A3D9',
  accent: '#FFB938',
  accentText: '#1F1400',
  positive: '#34EBA8',
  negative: '#FF5C7A',
  border: '#36306E',
} as const;

/** The app is always dark: both schemes use the dusk palette. */
export const Colors = {
  light: dusk,
  dark: dusk,
} as const;

/**
 * Bricolage Grotesque, loaded in the root layout, for screen titles and money amounts. Each weight
 * is its own family, so set `fontFamily` and leave `fontWeight` unset.
 */
export const Display = {
  semiBold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extraBold: 'BricolageGrotesque_800ExtraBold',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
