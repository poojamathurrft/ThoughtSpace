import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn('h-10 w-full rounded-[10px] border border-plum/50 bg-surface px-3 text-sm placeholder:text-muted/70 focus:border-plum aria-[invalid=true]:border-danger', className)} {...p} />
));

export function Field({ label, error, children, htmlFor }: { label: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-brand-700">{label}</label>
      {children}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
