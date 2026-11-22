import type { Metadata } from 'next';
import { isISODate } from '@/lib/dates';
import { getWeek, weekStartOf } from '@/features/owner/queries';
import { ScheduleView } from '@/features/owner/components/ScheduleView';

export const metadata: Metadata = { title: 'Schedule' };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const data = await getWeek(isISODate(week) ? weekStartOf(week) : undefined);
  return <ScheduleView data={data} />;
}
