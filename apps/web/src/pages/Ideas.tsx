import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageCircle, Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate, label } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Select, Status, Textarea } from '@/components/ui/kit';
import { Washi, Sparkle } from '@/components/decor';
import { cn } from '@/lib/utils';

interface Idea { id: string; title: string; description: string; status: string; implementationNotes?: string | null; createdAt: string; creator: { id: string; name: string }; project?: { name: string } | null; contributors: { user: { id: string; name: string } }[]; _count?: { comments: number };
  comments?: { id: string; body: string; createdAt: string; author: { name: string } }[]; pointTx?: { id: string; amount: number }[] }
const STAGE: Record<string, number> = { SUBMITTED: 15, UNDER_CONSIDERATION: 40, ACCEPTED: 65, IMPLEMENTED: 100, REJECTED: 0 };
const TAPE = ['lavender', 'butter', 'sage', 'blush'] as const; const TILT = ['-rotate-1', 'rotate-1', 'rotate-0', '-rotate-[0.5deg]'];

export function IdeaBoard() {
  const [open, setOpen] = useState(false); const q = useGet<Idea[]>('/ideas'); const projects = useGet<{ id: string; name: string }[]>('/projects');
  const add = useAct((v: Record<string, string>) => api('/ideas', { method: 'POST', body: { title: v.title, description: v.description, projectId: v.projectId || undefined } }), ['/ideas'], 'Idea shared — thank you!');
  return (
    <div>
      <PageHeader title="Ideas garden" sub="Plant an idea, let the team water it." action={<Button onClick={() => setOpen(true)}><Plus size={16} />Share an idea</Button>} />
      {q.isLoading ? <Skeleton className="h-40" /> : !q.data?.length ? <Card><EmptyState title="No ideas yet" body="Visited somewhere inspiring? Share what you noticed." /></Card> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{q.data.map((i, n) => (
          <Link key={i.id} to={`/ideas/${i.id}`} className={cn('group relative block rounded-[14px] border border-line bg-surface p-5 pt-7 shadow-soft transition-transform hover:-translate-y-1 hover:rotate-0', TILT[n % 4])}>
            <Washi tone={TAPE[n % 4]} className="-top-2 left-6" />
            <div className="flex items-start justify-between gap-2"><h2 className="font-display text-lg font-semibold leading-snug">{i.title}</h2>{i.status === 'IMPLEMENTED' && <Sparkle />}</div>
            <p className="mt-1 line-clamp-3 text-sm text-muted">{i.description}</p>
            <div className="mt-3 flex items-center justify-between text-xs"><Status s={i.status} /><span className="flex items-center gap-1 text-muted"><MessageCircle size={14} />{i._count?.comments ?? 0}</span></div>
            <div className="mt-2 h-1.5 rounded-full bg-blush/60"><div className="h-full rounded-full bg-plum transition-all" style={{ width: `${STAGE[i.status]}%` }} /></div>
            <p className="mt-2 text-xs text-muted">by {i.contributors.map((c) => c.user.name).join(', ') || i.creator.name}</p>
          </Link>))}</div>)}
      <FormModal open={open} onClose={() => setOpen(false)} title="Share an idea" busy={add.isPending} onSubmit={async (v) => { await add.mutateAsync(v); setOpen(false); }}
        fields={[{ name: 'title', label: 'Idea', required: true }, { name: 'description', label: 'Tell us more', type: 'textarea', required: true }, { name: 'projectId', label: 'Related project', type: 'select', options: projects.data?.map((p) => ({ value: p.id, label: p.name })) }]} />
    </div>
  );
}

export function IdeaDetail() {
  const { id } = useParams(); const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const [c, setC] = useState('');
  const q = useGet<Idea>(`/ideas/${id}`, ['/ideas', id]); const inv = ['/ideas'];
  const comment = useAct(() => api(`/ideas/${id}/comments`, { method: 'POST', body: { body: c } }), inv);
  const patch = useAct((b: object) => api(`/ideas/${id}`, { method: 'PATCH', body: b }), inv, 'Idea updated');
  const people = useGet<{ id: string; name: string; role: { key: string } }[]>(admin ? '/users' : null);
  const contrib = useAct((uid: string) => api(`/ideas/${id}/contributors/${uid}`, { method: 'POST' }), inv, 'Contributor added');
  const award = useAct((v: Record<string, string>) => api('/points', { method: 'POST', body: { internId: v.internId, amount: Number(v.amount), reason: v.reason || 'Idea contribution', ideaId: id } }), inv, 'Points awarded');
  const [pts, setPts] = useState(false);
  if (!q.data) return <Skeleton className="h-64" />; const i = q.data;
  return (
    <div className="space-y-5">
      <Link to="/ideas" className="text-sm text-muted underline">← Ideas</Link>
      <Card className="p-6"><div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-3xl font-semibold">{i.title}</h1><Status s={i.status} /></div>
        <p className="mt-1 text-sm text-muted">Shared {fmtDate(i.createdAt)} · contributors: {i.contributors.map((x) => x.user.name).join(', ')}{i.project ? ` · ${i.project.name}` : ''}</p>
        <p className="mt-3 whitespace-pre-wrap">{i.description}</p>{i.implementationNotes && <p className="mt-3 rounded-[10px] bg-sage/60 p-3 text-sm"><strong>Implementation:</strong> {i.implementationNotes}</p>}
        {!!i.pointTx?.length && <p className="mt-2 text-sm text-muted">Points awarded: {i.pointTx.reduce((s, p) => s + p.amount, 0)}</p>}</Card>
      {admin && <Card className="flex flex-wrap items-center gap-2 p-4"><Select aria-label="Status" className="w-52" value={i.status} onChange={(e) => patch.mutate({ status: e.target.value })}>{['SUBMITTED', 'UNDER_CONSIDERATION', 'ACCEPTED', 'REJECTED', 'IMPLEMENTED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        <Select aria-label="Add contributor" className="w-48" value="" onChange={(e) => e.target.value && contrib.mutate(e.target.value)}><option value="">Add contributor…</option>{people.data?.filter((p) => p.role.key !== 'ADMIN').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Button variant="secondary" size="sm" onClick={() => setPts(true)}>Award points</Button></Card>}
      <Card className="p-5"><h2 className="font-display text-lg font-semibold">Discussion</h2><ul className="mt-2 space-y-3">{i.comments?.map((x) => <li key={x.id} className="text-sm"><strong>{x.author.name}</strong> <span className="text-muted">{fmtDate(x.createdAt)}</span><p className="whitespace-pre-wrap">{x.body}</p></li>)}</ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (c.trim()) comment.mutate(undefined, { onSuccess: () => setC('') }); }}><Textarea aria-label="Add a thought" rows={2} value={c} onChange={(e) => setC(e.target.value)} placeholder="Add a thought or suggestion…" /><Button className="self-end">Post</Button></form></Card>
      <FormModal open={pts} onClose={() => setPts(false)} title="Award points for this idea" busy={award.isPending} onSubmit={async (v) => { await award.mutateAsync(v); setPts(false); }}
        fields={[{ name: 'internId', label: 'Contributor', type: 'select', required: true, options: i.contributors.map((x) => ({ value: x.user.id, label: x.user.name })) }, { name: 'amount', label: 'Points', type: 'number', required: true }, { name: 'reason', label: 'Reason', defaultValue: 'Idea contribution' }]} />
    </div>
  );
}
