import type { ReactNode } from 'react';

/** Original inline illustration (a cup + thought bubble). Swap for Open Peeps / unDraw assets when vetted. */
export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <svg width="96" height="80" viewBox="0 0 96 80" fill="none" aria-hidden>
        <circle cx="66" cy="16" r="6" className="fill-brand-100" /><circle cx="76" cy="8" r="3" className="fill-brand-100" />
        <path d="M18 34h44v18a16 16 0 0 1-16 16h-12A16 16 0 0 1 18 52V34Z" className="fill-brand-50 stroke-brand-500" strokeWidth="2" />
        <path d="M62 38h6a6 6 0 0 1 0 12h-6" className="stroke-brand-500" strokeWidth="2" />
        <path d="M30 24c0-4 4-4 4-8M42 24c0-4 4-4 4-8" className="stroke-accent" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <h3 className="mt-4 font-display text-lg">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export const ErrorState = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div role="alert" className="p-6 text-center text-sm text-danger">{message}{retry && <button className="ml-2 underline" onClick={retry}>Retry</button>}</div>
);
