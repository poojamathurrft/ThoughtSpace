import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormModal, PageHeader } from '@/components/ui/kit';
import { cn } from '@/lib/utils';

interface Item { type: 'task' | 'leave' | 'event' | 'milestone'; id: string; title: string; start: string; end: string }
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
// Distinct shapes/labels as well as colours, so colour is never the only signal.
const STYLE: Record<Item['type'], { cls: string; tag: string }> = { task: { cls: 'bg-turq-soft text-turq-ink', tag: 'Due' }, leave: { cls: 'bg-coral-soft text-coral-ink', tag: 'Leave' }, event: { cls: 'bg-magenta-soft text-magenta-ink', tag: 'Event' }, milestone: { cls: 'bg-lime-soft text-lime-ink', tag: 'Milestone' } };

export default function Calendar() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const [anchor, setAnchor] = useState(() => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); }); const [view, setView] = useState<'month' | 'week'>('month'); const [m, setM] = useState(false);
  const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1)); const gridStart = view === 'month' ? addDays(first, -((first.getUTCDay() + 6) % 7)) : addDays(anchor, -((anchor.getUTCDay() + 6) % 7));
  const days = Array.from({ length: view === 'month' ? 42 : 7 }, (_, i) => addDays(gridStart, i));
  const q = useGet<{ items: Item[] }>(`/calendar?from=${ymd(days[0])}&to=${ymd(days.at(-1)!)}`);
  const add = useAct((v: Record<string, string>) => api('/calendar/events', { method: 'POST', body: { title: v.title, date: v.date, kind: v.kind || 'EVENT' } }), ['/calendar'], 'Event added');
  const on = (d: Date) => (q.data?.items ?? []).filter((i) => i.start <= ymd(d) && i.end >= ymd(d));
  const step = (n: number) => setAnchor(view === 'month' ? new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + n, 1)) : addDays(anchor, 7 * n));
  const title = view === 'month' ? first.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : `Week of ${days[0].toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
  return (
    <div>
      <PageHeader title="Calendar" sub="Deadlines, leave, events and milestones in one planner." action={admin && <Button onClick={() => setM(true)}>Add event</Button>} />
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-1"><Button size="icon" variant="ghost" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft size={18} /></Button><h2 className="min-w-44 text-center font-display text-xl font-semibold">{title}</h2><Button size="icon" variant="ghost" aria-label="Next" onClick={() => step(1)}><ChevronRight size={18} /></Button></div>
          <div className="flex gap-2">{(['month', 'week'] as const).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={cn('rounded-full px-3 py-1 text-sm font-semibold', view === v ? 'bg-plum text-white' : 'border border-line hover:bg-powder')}>{v === 'month' ? 'Month' : 'Week'}</button>)}</div></div>
        <div className="mb-2 flex flex-wrap gap-3 text-xs">{Object.values(STYLE).map((s) => <span key={s.tag} className={cn('rounded-full px-2 py-0.5 font-semibold', s.cls)}>{s.tag}</span>)}</div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase text-muted">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">{days.map((d) => { const today = ymd(d) === ymd(new Date()); const other = view === 'month' && d.getUTCMonth() !== first.getUTCMonth();
          return <div key={ymd(d)} className={cn('min-h-20 rounded-[10px] border p-1 sm:min-h-28', today ? 'border-plum bg-powder' : 'border-line', other && 'bg-paper', view === 'week' && 'min-h-48')}>
            <div className={cn('text-xs font-bold', today ? 'text-brand-700' : other ? 'text-muted' : '')}>{d.getUTCDate()}</div>
            <ul className="mt-0.5 space-y-0.5">{on(d).slice(0, view === 'week' ? 20 : 3).map((i) => <li key={i.type + i.id + ymd(d)} className={cn('truncate rounded px-1 text-[11px] font-semibold leading-5', STYLE[i.type].cls)} title={`${STYLE[i.type].tag}: ${i.title}`}>{i.type === 'task' ? <Link to={`/tasks/${i.id}`}>{i.title}</Link> : i.title}</li>)}{view === 'month' && on(d).length > 3 && <li className="text-[11px] text-muted">+{on(d).length - 3} more</li>}</ul></div>; })}</div>
      </Card>
      <FormModal open={m} onClose={() => setM(false)} title="Add event" busy={add.isPending} onSubmit={async (v) => { await add.mutateAsync(v); setM(false); }} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'kind', label: 'Type', type: 'select', defaultValue: 'EVENT', options: [{ value: 'EVENT', label: 'Event' }, { value: 'MILESTONE', label: 'Milestone' }, { value: 'MEETING', label: 'Meeting' }] }]} />
    </div>
  );
}
