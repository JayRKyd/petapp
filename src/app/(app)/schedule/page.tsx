import type { Metadata } from 'next';
import { isISODate } from '@/lib/dates';
import { getWeek, weekStartOf } from '@/features/owner/queries';
import { ScheduleView } from '@/features/owner/components/ScheduleView';

export const metadata: Metadata = { title: 'Schedule' };

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ week?: string; view?: string; day?: string }> }) {
  const { week, view, day } = await searchParams;
  const data = await getWeek(isISODate(week) ? weekStartOf(week) : isISODate(day) ? weekStartOf(day) : undefined);
  const inWeek = isISODate(day) && data.days.some((d) => d.date === day);
  const shownDay = inWeek ? day : data.days.some((d) => d.date === data.today) ? data.today : data.weekStart;
  return <ScheduleView data={data} view={view === 'day' ? 'day' : 'week'} day={shownDay} />;
}
