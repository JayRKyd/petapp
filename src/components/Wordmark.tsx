import { cn } from '@/lib/utils';

/**
 * The business's name in the flyer's style: pink script over the second word,
 * a small gold crown, the tagline underneath. Drawn as type until the owner
 * supplies the logo as its own image. The name is split on its last word, so
 * "Bath & Boujie Pawlour" reads as two lines and any other name still works.
 */
export function Wordmark({ name, tagline, size = 'md', onDark = false, className }: { name: string; tagline?: string; size?: 'sm' | 'md' | 'lg'; onDark?: boolean; className?: string }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop()! : '';
  const first = words.join(' ');
  const scale = { sm: 'text-[1.35rem]', md: 'text-[2.1rem]', lg: 'text-[2.8rem]' }[size];
  const scaleLast = { sm: 'text-[1.35rem]', md: 'text-[1.7rem]', lg: 'text-[2.2rem]' }[size];
  const crown = { sm: 'hidden', md: '-left-2 -top-2.5 text-sm', lg: '-left-2.5 -top-3 text-base' }[size];

  if (size === 'sm') {
    return (
      <span className={cn('inline-flex items-center gap-2 leading-tight', className)}>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm text-primary-foreground shadow-[0_2px_8px_rgb(230_0_126/0.35)]" aria-hidden>
          🐾
        </span>
        <span className={cn('font-script', scale)}>
          <span className="whitespace-nowrap text-primary">{first || last}</span>
          {first && last ? <span className={cn('ml-1.5 whitespace-nowrap', onDark ? 'text-white' : 'text-foreground')}>{last}</span> : null}
        </span>
      </span>
    );
  }

  return (
    <span className={cn('inline-flex flex-col items-center pt-2 text-center leading-none', className)}>
      <span className={cn('relative font-script text-primary [text-shadow:0_1px_0_rgb(255_255_255/0.6),0_2px_8px_rgb(230_0_126/0.25)]', scale)}>
        <span className={cn('absolute -rotate-[18deg] text-[#E3B341]', crown)} aria-hidden>
          ♛
        </span>
        {first || last}
      </span>
      {first && last ? <span className={cn('-mt-1 font-script', scaleLast, onDark ? 'text-white' : 'text-foreground')}>{last}</span> : null}
      {tagline ? <span className={cn('mt-2.5 font-display text-[0.7rem] font-semibold uppercase tracking-[0.08em]', onDark ? 'text-[#F4A9D0]' : 'text-muted-foreground')}>{tagline}</span> : null}
    </span>
  );
}
