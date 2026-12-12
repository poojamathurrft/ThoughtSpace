import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { fmtDate, label } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Progress, Select, Status } from '@/components/ui/kit';

export default function Learning() {
  const goals = useGet<any[]>('/goals'); const acts = useGet<any[]>('/activities'); const skills = useGet<{ id: string; name: string }[]>('/growth/skills'); const cats = useGet<{ id: string; name: string }[]>('/activity-categories');
  const [m, setM] = useState<'goal' | 'act' | null>(null);
  const addGoal = useAct((v: Record<string, string>) => api('/goals', { method: 'POST', body: { title: v.title, description: v.description || undefined, skillId: v.skillId || undefined, targetDate: v.targetDate || undefined } }), ['/goals'], 'Goal added');
  const addAct = useAct((v: Record<string, string>) => api('/activities', { method: 'POST', body: { title: v.title, description: v.description || undefined, categoryId: v.categoryId || undefined, activityDate: v.date || undefined, location: v.location || undefined, notes: v.notes || undefined } }), ['/activities'], 'Activity added');
  const upGoal = useAct((v: { id: string; b: object }) => api(`/goals/${v.id}`, { method: 'PATCH', body: v.b }), ['/goals', 'dashboard']);
  const upAct = useAct((v: { id: string; b: object }) => api(`/activities/${v.id}`, { method: 'PATCH', body: v.b }), ['/activities']);
  return (
    <div>
      <PageHeader title="Learning goals" sub="What you want to learn, and what you’ve done to get there." action={<div className="flex gap-2"><Button onClick={() => setM('goal')}><Plus size={16} />Goal</Button><Button variant="secondary" onClick={() => setM('act')}><Plus size={16} />Activity</Button></div>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5"><h2 className="font-display text-lg font-semibold">Goals</h2>{!goals.data?.length ? <EmptyState title="No goals yet" body="Add something you’d love to get better at." /> : <ul className="mt-2 space-y-3">{goals.data.map((g) => (
          <li key={g.id}><div className="flex items-center justify-between gap-2"><span className="font-semibold">{g.title}</span><Status s={g.status} /></div><Progress value={g.progress} label={g.title} />
            <div className="mt-1 flex gap-2"><input aria-label={`${g.title} progress`} type="range" min={0} max={100} step={10} defaultValue={g.progress} onMouseUp={(e) => upGoal.mutate({ id: g.id, b: { progress: Number(e.currentTarget.value), status: Number(e.currentTarget.value) >= 100 ? 'COMPLETED' : 'IN_PROGRESS' } })} className="accent-plum" /></div></li>))}</ul>}</Card>
        <Card className="p-5"><h2 className="font-display text-lg font-semibold">Activities</h2>{!acts.data?.length ? <EmptyState title="No activities yet" body="Cafe visits, workshops, experiments — log them here." /> : <ul className="mt-2 space-y-3 text-sm">{acts.data.map((a) => (
          <li key={a.id} className="rounded-[12px] border border-line p-3"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{a.title}</span><Status s={a.status} /></div><p className="text-muted">{a.category?.name ?? ''} {a.activityDate ? '· ' + fmtDate(a.activityDate) : ''} {a.location ? '· ' + a.location : ''}</p>
            <Select aria-label="Activity status" className="mt-2 w-40" value={a.status} onChange={(e) => upAct.mutate({ id: a.id, b: { status: e.target.value } })}>{['PROPOSED', 'PLANNED', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></li>))}</ul>}</Card>
      </div>
      <FormModal open={m === 'goal'} onClose={() => setM(null)} title="New learning goal" busy={addGoal.isPending} onSubmit={async (v) => { await addGoal.mutateAsync(v); setM(null); }} fields={[{ name: 'title', label: 'Goal', required: true }, { name: 'description', label: 'Details', type: 'textarea' }, { name: 'skillId', label: 'Related skill', type: 'select', options: skills.data?.map((s) => ({ value: s.id, label: s.name })) }, { name: 'targetDate', label: 'Target date', type: 'date' }]} />
      <FormModal open={m === 'act'} onClose={() => setM(null)} title="New learning activity" busy={addAct.isPending} onSubmit={async (v) => { await addAct.mutateAsync(v); setM(null); }} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'categoryId', label: 'Type', type: 'select', options: cats.data?.map((s) => ({ value: s.id, label: s.name })) }, { name: 'date', label: 'Date', type: 'date' }, { name: 'location', label: 'Location' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'notes', label: 'Notes & ideas', type: 'textarea' }]} />
    </div>
  );
}
