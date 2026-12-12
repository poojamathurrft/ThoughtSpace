import type { ReactNode } from 'react';
import { Sparkle } from '@/components/decor';
import { Peep, type PeepName } from '@/components/peep';

export function EmptyState({ title, body, action, peep = 'shrug' }: { title: string; body: string; action?: ReactNode; peep?: PeepName }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="relative">
        <Peep name={peep} size={112} tone="lavender" />
        <Sparkle className="absolute -right-3 top-2" size={14} />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export const ErrorState = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div role="alert" className="p-6 text-center text-sm text-danger">{message}{retry && <button className="ml-2 underline" onClick={retry}>Retry</button>}</div>
);
