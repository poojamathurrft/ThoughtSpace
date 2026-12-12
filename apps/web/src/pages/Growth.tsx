import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate, isoToday } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Progress, Select, Status } from '@/components/ui/kit';
import { SkillFlower } from '@/components/art';

interface Prog { skills: { skillId: string; name: string; history: { date: string; level: number }[] }[]; latest: any; goals: { status: string; count: number }[]; activities: { status: string; count: number }[]; scaleMax: number }
interface Assess { id: string; periodStart: string; periodEnd: string; strengths: string | null; weaknesses: string | null; improvementAreas: string | null; nextSteps: string | null; skillsDeveloping: string | null; skillsImproved: string | null; status: string; scores: { skill: { name: string }; level: number; comment: string | null }[]; intern?: { name: string } }

function Garden({ internId }: { internId: string }) {
  const p = useGet<Prog>(`/growth/progress/${internId}`); const a = useGet<Assess[]>(`/assessments?internId=${internId}`);
  if (p.isLoading) return <Skeleton className="h-48" />; if (!p.data) return null;
  const done = p.data.activities.find((x) => x.status === 'COMPLETED')?.count ?? 0; const goalsDone = p.data.goals.find((x) => x.status === 'COMPLETED')?.count ?? 0;
  return (
    <div className="space-y-6">
      <Card className="border-t-4 border-t-leaf bg-gradient-to-b from-leaf-wash to-surface p-5"><h2 className="font-display text-xl font-semibold text-leaf-ink">Growth garden</h2><p className="mb-3 text-sm text-muted">Each flower reflects the latest published review for that skill. The numbers are the real data.</p>
        {!p.data.skills.length ? <EmptyState title="Your garden is waiting" body="Flowers appear after your first growth review." /> : <div className="flex flex-wrap gap-4">{p.data.skills.map((s) => <SkillFlower key={s.skillId} name={s.name} level={s.history.at(-1)!.level} max={p.data!.scaleMax} />)}</div>}
        <p className="mt-3 text-sm text-muted">{goalsDone} goals completed · {done} learning activities completed</p></Card>
      {p.data.skills.some((s) => s.history.length > 1) && <Card className="p-5"><h2 className="font-display text-lg font-semibold text-leaf-ink">Progress over time</h2><ul className="mt-2 space-y-3 text-sm">{p.data.skills.filter((s) => s.history.length > 1).map((s) => <li key={s.skillId}><div className="font-semibold">{s.name}: {s.history.map((h) => h.level).join(' → ')}</div><Progress hue="leaf" value={(s.history.at(-1)!.level / p.data!.scaleMax) * 100} label={s.name} /></li>)}</ul></Card>}
      <Card className="p-5"><h2 className="font-display text-lg font-semibold">Reviews</h2>{!a.data?.length ? <p className="text-sm text-muted">No published reviews yet.</p> : <ul className="mt-2 space-y-4">{a.data.map((r) => (
        <li key={r.id} className="rounded-[12px] border border-line p-4 text-sm"><div className="font-semibold">{fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)} <Status s={r.status} /></div>
          {r.strengths && <p className="mt-1"><strong>Strengths:</strong> {r.strengths}</p>}{r.improvementAreas && <p><strong>To work on:</strong> {r.improvementAreas}</p>}{r.skillsDeveloping && <p><strong>Developing:</strong> {r.skillsDeveloping}</p>}{r.skillsImproved && <p><strong>Improved:</strong> {r.skillsImproved}</p>}{r.nextSteps && <p><strong>Next steps:</strong> {r.nextSteps}</p>}
          {!!r.scores.length && <p className="mt-1 text-muted">{r.scores.map((s) => `${s.skill.name} ${s.level}`).join(' · ')}</p>}</li>))}</ul>}</Card>
    </div>
  );
}

function AdminGrowth() {
  const people = useGet<{ id: string; name: string; role: { key: string }; isActive: boolean }[]>('/users'); const skills = useGet<{ id: string; name: string; description: string | null }[]>('/growth/skills'); const set = useGet<{ scaleMax: number }>('/growth/settings');
  const [sel, setSel] = useState(''); const [modal, setModal] = useState<'assess' | 'skill' | null>(null); const interns = people.data?.filter((p) => p.role.key !== 'ADMIN') ?? [];
  const goals = useGet<any[]>(sel ? `/goals?userId=${sel}` : null); const acts = useGet<any[]>(sel ? `/activities?userId=${sel}` : null);
  const assess = useAct((v: Record<string, string>) => api('/assessments', { method: 'POST', body: { internId: sel, periodStart: v.periodStart, periodEnd: v.periodEnd, strengths: v.strengths || undefined, weaknesses: v.weaknesses || undefined, skillsDeveloping: v.skillsDeveloping || undefined, skillsImproved: v.skillsImproved || undefined, improvementAreas: v.improvementAreas || undefined, nextSteps: v.nextSteps || undefined, publish: v.publish === 'yes',
    scores: (skills.data ?? []).filter((s) => v['s_' + s.id] !== '').map((s) => ({ skillId: s.id, level: Number(v['s_' + s.id]) })) } }), ['/assessments', '/growth/progress/' + sel], 'Review saved');
  const addSkill = useAct((v: Record<string, string>) => api('/growth/skills', { method: 'POST', body: { name: v.name, description: v.description || undefined, criteria: v.criteria || undefined } }), ['/growth/skills'], 'Skill added');
  const assignAct = useAct((v: Record<string, string>) => api('/activities', { method: 'POST', body: { userId: sel, title: v.title, description: v.description || undefined, activityDate: v.date || undefined } }), ['/activities'], 'Activity assigned');
  const [actModal, setActModal] = useState(false);
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end gap-3 p-4"><div><label htmlFor="who" className="block text-sm font-semibold">Team member</label><Select id="who" value={sel} onChange={(e) => setSel(e.target.value)} className="w-56"><option value="">Choose…</option>{interns.map((p) => <option key={p.id} value={p.id}>{p.name}{p.isActive ? '' : ' (inactive)'}</option>)}</Select></div>
        <Button disabled={!sel} onClick={() => setModal('assess')}><Plus size={16} />New review</Button><Button disabled={!sel} variant="secondary" onClick={() => setActModal(true)}>Assign activity</Button><Button variant="secondary" onClick={() => setModal('skill')}>Add skill</Button></Card>
      <Card className="p-4"><h2 className="font-display text-lg font-semibold">Skills you track</h2><p className="text-sm text-muted">Scale 0–{set.data?.scaleMax ?? 5} (change in Settings).</p><ul className="mt-1 text-sm">{skills.data?.map((s) => <li key={s.id}>{s.name}{s.description ? ` — ${s.description}` : ''}</li>)}{!skills.data?.length && <li className="text-muted">Add the skills you want to develop in your interns.</li>}</ul></Card>
      {sel && <><Garden internId={sel} />
        <Card className="p-4"><h2 className="font-display text-lg font-semibold">Learning goals</h2><ul className="mt-1 text-sm">{goals.data?.map((g) => <li key={g.id} className="py-1">{g.title} <Status s={g.status} /> {g.progress}%</li>)}{!goals.data?.length && <li className="text-muted">None yet.</li>}</ul></Card>
        <Card className="p-4"><h2 className="font-display text-lg font-semibold">Learning activities</h2><ul className="mt-1 text-sm">{acts.data?.map((g) => <li key={g.id} className="py-1">{g.title} <Status s={g.status} /> {g.activityDate ? fmtDate(g.activityDate) : ''}</li>)}{!acts.data?.length && <li className="text-muted">None yet.</li>}</ul></Card></>}
      <FormModal open={modal === 'assess'} onClose={() => setModal(null)} title="Growth review" description="Published reviews are permanent; start a new review to record change." busy={assess.isPending} onSubmit={async (v) => { await assess.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'periodStart', label: 'Period start', type: 'date', required: true }, { name: 'periodEnd', label: 'Period end', type: 'date', required: true, defaultValue: isoToday() },
          { name: 'strengths', label: 'Strengths', type: 'textarea' }, { name: 'weaknesses', label: 'Weaknesses', type: 'textarea' }, { name: 'skillsDeveloping', label: 'Skills being developed', type: 'textarea' }, { name: 'skillsImproved', label: 'Skills improved', type: 'textarea' }, { name: 'improvementAreas', label: 'Areas needing improvement', type: 'textarea' }, { name: 'nextSteps', label: 'Suggested next steps', type: 'textarea' },
          ...(skills.data ?? []).map((s) => ({ name: 's_' + s.id, label: `${s.name} level (0–${set.data?.scaleMax ?? 5})`, type: 'number' as const })),
          { name: 'publish', label: 'Visibility', type: 'select', defaultValue: 'no', options: [{ value: 'no', label: 'Save as draft' }, { value: 'yes', label: 'Publish to intern now' }] }]} />
      <FormModal open={modal === 'skill'} onClose={() => setModal(null)} title="Add a skill" busy={addSkill.isPending} onSubmit={async (v) => { await addSkill.mutateAsync(v); setModal(null); }} fields={[{ name: 'name', label: 'Skill', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'criteria', label: 'Assessment criteria', type: 'textarea' }]} />
      <FormModal open={actModal} onClose={() => setActModal(false)} title="Assign a learning activity" busy={assignAct.isPending} onSubmit={async (v) => { await assignAct.mutateAsync(v); setActModal(false); }} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'date', label: 'Date', type: 'date' }]} />
    </div>
  );
}

export default function Growth() {
  const { user } = useAuth();
  return <div><PageHeader title={user!.role === 'ADMIN' ? 'Growth & learning' : 'My growth'} sub="Development is tracked through reviews, goals and activities — never a hidden score." />{user!.role === 'ADMIN' ? <AdminGrowth /> : <Garden internId={user!.id} />}</div>;
}
