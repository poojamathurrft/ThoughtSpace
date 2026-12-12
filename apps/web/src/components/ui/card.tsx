import { HUE_CLASS, type Hue } from '@/lib/brand';
import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';
export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) =>
  <div className={cn('rounded-[14px] border border-line bg-surface shadow-soft', className)} {...p} />;
export const Badge = ({ tone = 'neutral', className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'ok' | 'warn' | 'danger' | Hue }) =>
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
    { neutral: 'bg-lavender text-brand-700', ok: 'bg-sage text-ok', warn: 'bg-butter text-warn', danger: 'bg-blush text-danger', coral: HUE_CLASS.coral.chip, lime: HUE_CLASS.lime.chip, turq: HUE_CLASS.turq.chip, leaf: HUE_CLASS.leaf.chip, magenta: HUE_CLASS.magenta.chip }[tone], className)} {...p} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-blush/60', className)} />;
