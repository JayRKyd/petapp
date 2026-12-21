import Image from 'next/image';
import { cn } from '@/lib/utils';

/**
 * The owner's logo beside the business's name in the flyer's style: pink
 * script, the last word in black under it, the tagline underneath. The name
 * is split on its last word, so "Bath & Boujie Pawlour" reads as two lines
 * and any other name still works. The logo file is public/logo.jpg.
 */
export function Wordmark({ name, tagline, size = 'md', onDark = false, className }: { name: string; tagline?: string; size?: 'sm' | 'md' | 'lg'; onDark?: boolean; className?: string }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop()! : '';
  const first = words.join(' ');
  const scale = { sm: 'text-[1.35rem]', md: 'text-[2.1rem]', lg: 'text-[2rem]' }[size];
  const scaleLast = { sm: 'text-[1.35rem]', md: 'text-[1.7rem]', lg: 'text-[1.65rem]' }[size];
  const logo = { sm: 40, md: 72, lg: 80 }[size];

  const picture = (
    <Image
      src="/logo.jpg"
      alt=""
      width={logo}
      height={logo}
      priority={size !== 'sm'}
      className={cn('shrink-0 rounded-full object-cover ring-2', onDark ? 'ring-[#F4A9D0]/60' : 'ring-white', size === 'sm' ? 'shadow-[0_2px_8px_rgb(230_0_126/0.25)]' : 'shadow-[0_4px_16px_rgb(230_0_126/0.3)]')}
      style={{ width: logo, height: logo }}
    />
  );

  if (size === 'sm') {
    return (
      <span className={cn('inline-flex items-center gap-2.5 leading-tight', className)}>
        {picture}
        <span className={cn('font-script', scale)}>
          <span className={cn('whitespace-nowrap', onDark ? 'text-[#ff8ac5]' : 'text-primary')}>{first || last}</span>
          {first && last ? <span className={cn('ml-1.5 whitespace-nowrap', onDark ? 'text-white' : 'text-foreground')}>{last}</span> : null}
        </span>
      </span>
    );
  }

  return (
    <span className={cn('inline-flex items-center gap-4 text-left leading-none', size === 'lg' && 'gap-5', className)}>
      {picture}
      <span className="inline-flex flex-col items-start">
        <span className={cn('whitespace-nowrap font-script text-primary [text-shadow:0_1px_0_rgb(255_255_255/0.6),0_2px_8px_rgb(230_0_126/0.25)]', scale)}>{first || last}</span>
        {first && last ? <span className={cn('-mt-1 whitespace-nowrap font-script', scaleLast, onDark ? 'text-white' : 'text-foreground')}>{last}</span> : null}
        {tagline ? <span className={cn('mt-2 whitespace-nowrap font-display text-[0.68rem] font-semibold uppercase tracking-[0.06em]', onDark ? 'text-[#F4A9D0]' : 'text-muted-foreground')}>{tagline}</span> : null}
      </span>
    </span>
  );
}
