import type { Metadata } from 'next';
import { getMoney } from '@/features/owner/queries';
import { MoneyView } from '@/features/owner/components/MoneyView';

export const metadata: Metadata = { title: 'Money' };

export default async function MoneyPage() {
  const data = await getMoney();
  return <MoneyView data={data} />;
}
