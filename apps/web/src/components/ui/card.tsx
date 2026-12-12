import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';
export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) =>
  <div className={cn('rounded-[14px] border border-line bg-surface shadow-soft', className)} {...p} />;
export const Badge = ({ tone = 'neutral', className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'ok' | 'warn' | 'danger' }) =>
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
    { neutral: 'bg-lavender text-brand-700', ok: 'bg-sage text-ok', warn: 'bg-butter text-warn', danger: 'bg-blush text-danger' }[tone], className)} {...p} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-blush/60', className)} />;
