import { forwardRef, useState, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { HUE_CLASS, type Hue } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { Badge } from './card';
import { Button } from './button';
import { Field, Input } from './field';
import { Modal } from './dialog';

export const PageHeader = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-3xl font-semibold">{title}</h1>{sub && <p className="text-sm text-muted">{sub}</p>}</div>{action}</div>
);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <span className="relative block w-full">
    <select ref={ref} className={cn('h-10 w-full appearance-none rounded-[10px] border border-plum/50 bg-surface pl-3 pr-10 text-sm', className)} {...p} />
    <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-plum" />
  </span>
));
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} rows={3} className={cn('w-full rounded-[10px] border border-plum/50 bg-surface px-3 py-2 text-sm', className)} {...p} />
));
export const Progress = ({ value, label, hue }: { value: number; label?: string; hue?: Hue }) => (
  <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'} className="h-2 w-full overflow-hidden rounded-full bg-blush/60">
    <motion.div className={cn('h-full rounded-full', hue ? HUE_CLASS[hue].bar : 'bg-plum')} initial={false} animate={{ width: `${Math.min(100, Math.max(0, value))}%` }} transition={{ duration: 0.4 }} />
  </div>
);
const TONES: Record<string, 'neutral' | 'ok' | 'warn' | 'danger'> = { COMPLETED: 'ok', PAID: 'ok', APPROVED: 'ok', ACCEPTED: 'ok', IMPLEMENTED: 'ok', FULFILLED: 'ok', PUBLISHED: 'ok', ACTIVE: 'ok',
  PENDING: 'warn', SUBMITTED: 'warn', UNDER_REVIEW: 'warn', ON_HOLD: 'warn', UNDER_CONSIDERATION: 'warn', REQUESTED: 'warn', DRAFT: 'warn', REJECTED: 'danger', CANCELLED: 'danger', DROPPED: 'danger' };
export const Status = ({ s }: { s: string }) => <Badge tone={TONES[s] ?? 'neutral'}>{s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</Badge>;

export function Collapsible({ title, children, defaultOpen = false }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 py-2 text-left font-semibold">{title}<ChevronDown size={16} className={cn('transition-transform', open && 'rotate-180')} /></button>
      <motion.div initial={false} animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }} transition={{ duration: 0.18 }} className="overflow-hidden" aria-hidden={!open}>{children}</motion.div>
    </div>
  );
}

export type FieldDef = { name: string; label: string; type?: 'text' | 'textarea' | 'date' | 'number' | 'select' | 'email' | 'money' | 'url'; options?: { value: string; label: string }[]; required?: boolean; placeholder?: string; defaultValue?: string };
/** Generic dialog form. Server validation is authoritative; client only checks required fields. */
export function FormModal({ open, onClose, title, description, fields, submitLabel = 'Save', onSubmit, busy }: {
  open: boolean; onClose: () => void; title: string; description?: string; fields: FieldDef[]; submitLabel?: string; busy?: boolean; onSubmit: (v: Record<string, string>) => void | Promise<void>;
}) {
  const [errs, setErrs] = useState<Record<string, string>>({});
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={title} description={description}>
      <form className="space-y-3" noValidate onSubmit={async (e) => {
        e.preventDefault(); const fd = new FormData(e.currentTarget); const v: Record<string, string> = {}; const er: Record<string, string> = {};
        for (const f of fields) { v[f.name] = String(fd.get(f.name) ?? '').trim(); if (f.required && !v[f.name]) er[f.name] = 'Required'; }
        setErrs(er); if (Object.keys(er).length) return; await onSubmit(v);
      }}>
        {fields.map((f) => (
          <Field key={f.name} label={f.label + (f.required ? ' *' : '')} htmlFor={`f-${f.name}`} error={errs[f.name]}>
            {f.type === 'textarea' ? <Textarea id={`f-${f.name}`} name={f.name} defaultValue={f.defaultValue} placeholder={f.placeholder} />
              : f.type === 'select' ? <Select id={`f-${f.name}`} name={f.name} defaultValue={f.defaultValue ?? ''}><option value="">{f.required ? 'Choose…' : '—'}</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              : <Input id={`f-${f.name}`} name={f.name} defaultValue={f.defaultValue} placeholder={f.placeholder} type={f.type === 'money' ? 'text' : f.type ?? 'text'} inputMode={f.type === 'money' || f.type === 'number' ? 'decimal' : undefined} aria-invalid={!!errs[f.name]} />}
          </Field>
        ))}
        <Button className="w-full" disabled={busy}>{busy ? 'Saving…' : submitLabel}</Button>
      </form>
    </Modal>
  );
}
