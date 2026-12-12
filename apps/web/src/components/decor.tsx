import { cn } from '@/lib/utils';

/* Decorative SVGs only — always aria-hidden. Use sparingly. */
const base = { 'aria-hidden': true, focusable: false } as const;

export const Bow = ({ className, size = 28 }: { className?: string; size?: number }) => (
  <svg {...base} width={size} height={size} viewBox="0 0 32 32" fill="none" className={className}>
    <path d="M16 16 6 9c-2 4-2 10 0 14l10-7Zm0 0 10-7c2 4 2 10 0 14l-10-7Z" className="fill-blush stroke-rose" strokeWidth="1.5" strokeLinejoin="round" />
    <circle cx="16" cy="16" r="3" className="fill-rose" />
    <path d="M14 19l-3 7M18 19l3 7" className="stroke-rose" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
export const Sparkle = ({ className, size = 16 }: { className?: string; size?: number }) => (
  <svg {...base} width={size} height={size} viewBox="0 0 24 24" className={cn('fill-butter stroke-rose', className)} strokeWidth="1.2" strokeLinejoin="round">
    <path d="M12 2c.8 5.2 3.8 8.2 10 10-6.2 1.8-9.2 4.8-10 10-.8-5.2-3.8-8.2-10-10 6.2-1.8 9.2-4.8 10-10Z" />
  </svg>
);
export const Heart = ({ className, size = 14 }: { className?: string; size?: number }) => (
  <svg {...base} width={size} height={size} viewBox="0 0 24 24" className={cn('fill-blush stroke-rose', className)} strokeWidth="1.5" strokeLinejoin="round">
    <path d="M12 21C5 15.5 2.5 12 2.5 8.5A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 9.5 2.1C21.5 12 19 15.5 12 21Z" />
  </svg>
);
export const Flower = ({ className, size = 24 }: { className?: string; size?: number }) => (
  <svg {...base} width={size} height={size} viewBox="0 0 32 32" className={className}>
    {[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="16" cy="8.5" rx="4.2" ry="6" transform={`rotate(${r} 16 16)`} className="fill-powder stroke-rose" strokeWidth="1.2" />)}
    <circle cx="16" cy="16" r="3.4" className="fill-butter stroke-rose" strokeWidth="1.2" />
  </svg>
);
export const Squiggle = ({ className }: { className?: string }) => (
  <svg {...base} width="100%" height="8" preserveAspectRatio="none" viewBox="0 0 200 8" fill="none" className={className}>
    <path d="M0 4c8-6 12 6 20 0s12 6 20 0 12 6 20 0 12 6 20 0 12 6 20 0 12 6 20 0 12 6 20 0 12 6 20 0 12 6 20 0" className="stroke-rose/60" strokeWidth="1.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
  </svg>
);
/** Washi-tape strip for card corners. */
export const Washi = ({ className, tone = 'lavender' }: { className?: string; tone?: 'lavender' | 'butter' | 'sage' | 'blush' }) => (
  <span aria-hidden className={cn('absolute h-4 w-14 -rotate-3 opacity-90',
    { lavender: 'bg-lavender', butter: 'bg-butter', sage: 'bg-sage', blush: 'bg-blush' }[tone],
    '[background-image:repeating-linear-gradient(90deg,rgba(255,255,255,.55)_0_4px,transparent_4px_8px)]', className)} />
);
/** Handwritten annotation — decorative flourish only, never carries data. */
export const Hand = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn('font-hand text-xl text-accent', className)}>{children}</span>
);
