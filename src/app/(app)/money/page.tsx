import type { Metadata } from 'next';
import { getMoney } from '@/features/owner/queries';
import { MoneyView } from '@/features/owner/components/MoneyView';

export const metadata: Metadata = { title: 'Money' };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const data = await getMoney(month);
  return <MoneyView data={data} />;
}
