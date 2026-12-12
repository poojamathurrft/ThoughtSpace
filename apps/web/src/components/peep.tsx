import { cn } from '@/lib/utils';
import cafe from '@/assets/peeps/cafe.svg?url';
import calm from '@/assets/peeps/calm.svg?url';
import laptop from '@/assets/peeps/laptop.svg?url';
import pointing from '@/assets/peeps/pointing.svg?url';
import quiet from '@/assets/peeps/quiet.svg?url';
import shrug from '@/assets/peeps/shrug.svg?url';
import thinking from '@/assets/peeps/thinking.svg?url';
import welcome from '@/assets/peeps/welcome.svg?url';

/** Open Peeps (CC0, Pablo Stanley) — see assets/peeps/LICENSE.md. Chocolate line-art, transparent background. */
const PEEPS = { cafe, calm, laptop, pointing, quiet, shrug, thinking, welcome } as const;
export type PeepName = keyof typeof PEEPS;
const TONES = { blush: 'bg-blush', lavender: 'bg-lavender', butter: 'bg-butter', sage: 'bg-sage' } as const;

/** Decorative by default (alt=""); pass `alt` when the picture carries meaning. */
export function Peep({ name, size = 120, tone = 'blush', alt = '', className }: { name: PeepName; size?: number; tone?: keyof typeof TONES; alt?: string; className?: string }) {
  return (
    <div className={cn('relative inline-flex shrink-0 items-end justify-center', className)} style={{ width: size, height: size }}>
      <span aria-hidden className={cn('absolute inset-x-[8%] bottom-0 top-[18%] rounded-[44%_56%_48%_52%/52%_46%_54%_48%]', TONES[tone])} />
      <img src={PEEPS[name]} alt={alt} width={size} height={size} loading="lazy" decoding="async" className="relative h-full w-full object-contain object-bottom" />
    </div>
  );
}
