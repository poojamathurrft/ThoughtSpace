import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { Icon3D, iconFor } from '@/components/icon3d';

/** Achievement badge: a pastel 3D icon (chosen per milestone name). `locked` greys it. */
export function RewardBadge({ name, locked, size = 72, unlockedNow }: { name: string; locked?: boolean; size?: number; unlockedNow?: boolean }) {
  return (
    <motion.figure initial={unlockedNow ? { scale: 0.6, rotate: -12, opacity: 0 } : false} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} className="flex w-24 flex-col items-center text-center">
      <Icon3D name={iconFor(name)} size={size} alt={`${name}${locked ? ' (locked)' : ''}`} className={cn(locked && 'opacity-50 grayscale')} />
      <figcaption className="mt-1 text-xs font-semibold leading-tight">{name}</figcaption>
    </motion.figure>
  );
}

/** One flower per skill. Height reflects the recorded assessment level; the number is always shown beside it. */
export function SkillFlower({ name, level, max }: { name: string; level: number; max: number }) {
  const ratio = Math.max(0, Math.min(1, level / Math.max(1, max))); const stem = 14 + ratio * 46; const bloom = 6 + ratio * 8;
  return (
    <figure className="flex w-28 flex-col items-center text-center">
      <svg width="88" height="96" viewBox="0 0 88 96" role="img" aria-label={`${name}: level ${level} of ${max}`}>
        <ellipse cx="44" cy="90" rx="26" ry="5" className="fill-sage" />
        <motion.path d={`M44 90 C44 ${90 - stem / 2} 44 ${90 - stem / 2} 44 ${90 - stem}`} className="stroke-ok" strokeWidth="3" fill="none" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7 }} />
        <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.45, type: 'spring', stiffness: 200, damping: 14 }} style={{ transformOrigin: `44px ${90 - stem}px` }}>
          {level > 0 && [0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="44" cy={90 - stem - bloom * 0.75} rx={bloom * 0.55} ry={bloom * 0.8} transform={`rotate(${r} 44 ${90 - stem})`} className="fill-blush stroke-rose" strokeWidth="1.2" />)}
          <circle cx="44" cy={90 - stem} r={level > 0 ? bloom * 0.4 : 3} className={level > 0 ? 'fill-butter stroke-rose' : 'fill-sage stroke-ok'} strokeWidth="1.2" />
        </motion.g>
      </svg>
      <figcaption className="text-xs font-semibold leading-tight">{name}<br /><span className="font-normal text-muted">{level}/{max}</span></figcaption>
    </figure>
  );
}
