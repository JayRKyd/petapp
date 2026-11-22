import type { Metadata } from 'next';
import { addDays, todayISO } from '@/lib/dates';
import { getSettings, listOverrides } from '@/features/settings/queries';
import { SettingsView } from '@/features/settings/components/SettingsView';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const today = todayISO();
  const [settings, overrides] = await Promise.all([getSettings(), listOverrides(today, addDays(today, 365))]);
  return <SettingsView settings={settings} overrides={overrides} today={today} />;
}
