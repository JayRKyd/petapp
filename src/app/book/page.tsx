import type { Metadata } from 'next';
import { Clock, MapPin, PawPrint, Phone } from 'lucide-react';
import { getAvailability } from '@/features/booking/queries';
import { getSettings } from '@/features/settings/queries';
import { BookingFlow } from '@/features/booking/components/BookingFlow';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { business } = await getSettings();
  return { title: `Book a groom · ${business.name}` };
}

/**
 * The public page. On a phone it is the booking flow edge to edge; on a
 * desktop it is a small website: the business up top, the flow across the
 * width, and the running summary on the right.
 */
export default async function BookPage() {
  const availability = await getAvailability();
  const { business } = availability;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hidden border-b bg-card md:block">
        <div className="mx-auto flex w-full max-w-[1500px] items-center justify-between gap-6 px-[6vw] py-4">
          <div className="flex items-center gap-3 font-display text-xl font-bold">
            <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground">
              <PawPrint className="size-4" />
            </span>
            {business.name}
          </div>
          <ul className="flex items-center gap-6 text-sm text-muted-foreground">
            {business.town && <li className="flex items-center gap-1.5"><MapPin className="size-4" /> {business.town}</li>}
            <li className="flex items-center gap-1.5"><Clock className="size-4" /> {business.hoursLine}</li>
            {business.phone && <li className="flex items-center gap-1.5"><Phone className="size-4" /> <span className="select-all text-foreground">{business.phone}</span></li>}
          </ul>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[430px] flex-1 md:max-w-[1500px] md:px-[6vw] md:py-8">
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-8">
          <BookingFlow availability={availability} />
        </div>
      </main>

      <footer className="hidden border-t md:block">
        <div className="mx-auto flex w-full max-w-[1500px] flex-wrap items-center justify-between gap-3 px-[6vw] py-5 text-sm text-muted-foreground">
          <span>{business.name}{business.town ? ` · ${business.town}` : ''}</span>
          <span>{business.hoursLine}{business.phone ? ` · ${business.phone}` : ''}</span>
        </div>
      </footer>
    </div>
  );
}
