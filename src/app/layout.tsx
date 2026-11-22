import type { Metadata, Viewport } from 'next';
import { Nunito, Outfit, Pacifico } from 'next/font/google';
import { getSettings } from '@/features/settings/queries';
import './globals.css';

const body = Nunito({ variable: '--font-body', subsets: ['latin'], weight: ['400', '600', '700'] });
const display = Outfit({ variable: '--font-display', subsets: ['latin'], weight: ['500', '600', '700'] });
const script = Pacifico({ variable: '--font-script', subsets: ['latin'], weight: '400' });

export async function generateMetadata(): Promise<Metadata> {
  const { business } = await getSettings();
  return { title: business.name, description: `Book a groom online with ${business.name}${business.town ? ` in ${business.town}` : ''}.` };
}

export const viewport: Viewport = {
  themeColor: '#E6007E',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${body.variable} ${display.variable} ${script.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
