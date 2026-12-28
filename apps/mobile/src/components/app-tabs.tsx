import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { useBudget } from '@/state/budget-context';

const colors = Colors.dark;

export default function AppTabs() {
  const { backupDue } = useBudget();
  return (
    <NativeTabs
      // No effect on iOS 26+, where the system draws the (glass) tab bar.
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundSelected}
      tintColor={colors.accent}
      labelStyle={{ default: { color: colors.textSecondary }, selected: { color: colors.accent } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="dollarsign.circle" md="payments" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="period">
        <NativeTabs.Trigger.Label>Month</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="rewards">
        <NativeTabs.Trigger.Label>Rewards</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="trophy" md="emoji_events" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="budget">
        <NativeTabs.Trigger.Label>Budget</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="slider.horizontal.3" md="tune" />
        {/* An empty badge shows as a dot: a backup is due (see the Backup card). */}
        <NativeTabs.Trigger.Badge hidden={!backupDue} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
