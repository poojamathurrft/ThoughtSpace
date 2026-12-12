import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';
export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) =>
  <div className={cn('rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgba(31,38,35,.04)]', className)} {...p} />;
export const Badge = ({ tone = 'neutral', className, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'ok' | 'warn' | 'danger' }) =>
  <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
    { neutral: 'bg-brand-50 text-brand-700', ok: 'bg-ok/10 text-ok', warn: 'bg-warn/10 text-warn', danger: 'bg-danger/10 text-danger' }[tone], className)} {...p} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-md bg-line/70', className)} />;
