import type { Metadata } from 'next';
import { PawPrint } from 'lucide-react';
import { getSettings } from '@/features/settings/queries';
import { SignInForm } from './SignInForm';

const OWNER_ROUTES = ['/today', '/schedule', '/clients', '/money', '/settings'];

export async function generateMetadata(): Promise<Metadata> {
  const { business } = await getSettings();
  return { title: `Sign in · ${business.name}` };
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, { business }] = await Promise.all([searchParams, getSettings()]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-5 py-10">
      <div className="flex items-center gap-2.5 font-display text-xl font-bold">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
          <PawPrint className="size-4" />
        </span>
        {business.name}
      </div>
      <SignInForm next={next && OWNER_ROUTES.some((r) => next === r || next.startsWith(r + '/')) ? next : '/today'} />
    </main>
  );
}
