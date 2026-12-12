import { useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate, isoToday, label } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Select, Status, Textarea } from '@/components/ui/kit';

interface F { id: string; type: string; category: string | null; feedbackDate: string; strengths: string | null; improvements: string | null; comments: string | null; nextSteps: string | null; visibility: string; intern?: { name: string }; responses: { id: string; body: string; author: { name: string }; createdAt: string }[] }

export default function Feedback() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const [sel, setSel] = useState(''); const [m, setM] = useState<'fb' | 'note' | null>(null);
  const people = useGet<{ id: string; name: string; role: { key: string } }[]>(admin ? '/users' : null); const q = useGet<F[]>(admin ? (sel ? `/feedback?internId=${sel}` : '/feedback') : '/feedback');
  const notes = useGet<{ id: string; body: string; createdAt: string }[]>(admin && sel ? `/admin-notes?internId=${sel}` : null);
  const trends = useGet<{ byMonth: { month: string; count: number }[] }>(admin && sel ? `/feedback/trends/${sel}` : null);
  const inv = ['/feedback', '/admin-notes?internId=' + sel];
  const add = useAct((v: Record<string, string>) => api('/feedback', { method: 'POST', body: { internId: sel, type: v.type, category: v.category || undefined, feedbackDate: v.feedbackDate, strengths: v.strengths || undefined, improvements: v.improvements || undefined, comments: v.comments || undefined, nextSteps: v.nextSteps || undefined, publish: v.publish === 'yes' } }), inv, 'Feedback saved');
  const publish = useAct((id: string) => api(`/feedback/${id}/publish`, { method: 'POST' }), inv, 'Published');
  const note = useAct((v: Record<string, string>) => api('/admin-notes', { method: 'POST', body: { internId: sel, body: v.body } }), inv, 'Private note saved');
  const respond = useAct((v: { id: string; body: string }) => api(`/feedback/${v.id}/responses`, { method: 'POST', body: { body: v.body } }), inv, 'Response sent');
  const [r, setR] = useState<Record<string, string>>({});
  return (
    <div>
      <PageHeader title={admin ? 'Feedback' : 'My feedback'} sub={admin ? 'Biweekly feedback, recorded properly.' : 'Notes from Pooja, and space to respond.'} />
      {admin && <Card className="mb-5 flex flex-wrap items-end gap-3 p-4"><div><label htmlFor="who" className="block text-sm font-semibold">Team member</label><Select id="who" value={sel} onChange={(e) => setSel(e.target.value)} className="w-56"><option value="">All</option>{people.data?.filter((p) => p.role.key !== 'ADMIN').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>
        <Button disabled={!sel} onClick={() => setM('fb')}><Plus size={16} />New feedback</Button><Button disabled={!sel} variant="secondary" onClick={() => setM('note')}><Lock size={14} />Private note</Button></Card>}
      {admin && sel && <div className="mb-5 grid gap-4 md:grid-cols-2">
        <Card className="border-plum/30 bg-butter/40 p-4"><h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Lock size={14} />Private notes <span className="text-xs font-normal text-muted">(never visible to the intern)</span></h2><ul className="mt-2 text-sm">{notes.data?.map((n) => <li key={n.id} className="py-1"><span className="text-muted">{fmtDate(n.createdAt)}</span> — {n.body}</li>)}{!notes.data?.length && <li className="text-muted">No notes.</li>}</ul></Card>
        <Card className="p-4"><h2 className="font-display text-lg font-semibold">Feedback trend</h2><ul className="mt-2 text-sm">{trends.data?.byMonth.map((t) => <li key={t.month}>{t.month}: {t.count} published</li>)}{!trends.data?.byMonth.length && <li className="text-muted">Nothing published yet.</li>}</ul></Card></div>}
      {!q.data?.length ? <Card><EmptyState title="No feedback yet" body={admin ? 'Select a team member to record feedback.' : 'When Pooja shares feedback, it appears here.'} /></Card> : (
        <ul className="space-y-4">{q.data.map((f) => (
          <li key={f.id}><Card className="p-5"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{fmtDate(f.feedbackDate)}</span><Status s={f.type} />{f.category && <span className="text-sm text-muted">{f.category}</span>}{admin && <><Status s={f.visibility} />{f.intern && <span className="text-sm">{f.intern.name}</span>}</>}</div>
            <div className="mt-2 space-y-1 text-sm">{f.strengths && <p><strong>Strengths:</strong> {f.strengths}</p>}{f.improvements && <p><strong>Areas to improve:</strong> {f.improvements}</p>}{f.comments && <p className="whitespace-pre-wrap">{f.comments}</p>}{f.nextSteps && <p><strong>Next steps:</strong> {f.nextSteps}</p>}</div>
            {admin && f.visibility === 'DRAFT' && <Button size="sm" className="mt-2" onClick={() => publish.mutate(f.id)}>Publish to intern</Button>}
            {(f.visibility === 'PUBLISHED') && <div className="mt-3 border-t border-line pt-3"><ul className="space-y-1 text-sm">{f.responses.map((x) => <li key={x.id}><strong>{x.author.name}:</strong> {x.body}</li>)}</ul>
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (r[f.id]?.trim()) respond.mutate({ id: f.id, body: r[f.id] }, { onSuccess: () => setR({ ...r, [f.id]: '' }) }); }}><Textarea aria-label="Your response" rows={2} value={r[f.id] ?? ''} onChange={(e) => setR({ ...r, [f.id]: e.target.value })} placeholder="Reply…" /><Button className="self-end" size="sm">Reply</Button></form></div>}</Card></li>))}</ul>)}
      <FormModal open={m === 'fb'} onClose={() => setM(null)} title="New feedback" busy={add.isPending} onSubmit={async (v) => { await add.mutateAsync(v); setM(null); }}
        fields={[{ name: 'type', label: 'Type', type: 'select', defaultValue: 'DEVELOPMENTAL', options: ['DEVELOPMENTAL', 'FORMAL_EVALUATION'].map((s) => ({ value: s, label: label(s) })) }, { name: 'feedbackDate', label: 'Date', type: 'date', required: true, defaultValue: isoToday() }, { name: 'category', label: 'Category' },
          { name: 'strengths', label: 'Strengths', type: 'textarea' }, { name: 'improvements', label: 'Areas for improvement', type: 'textarea' }, { name: 'comments', label: 'Detailed comments', type: 'textarea' }, { name: 'nextSteps', label: 'Suggested next steps', type: 'textarea' },
          { name: 'publish', label: 'Visibility', type: 'select', defaultValue: 'no', options: [{ value: 'no', label: 'Draft (only you)' }, { value: 'yes', label: 'Publish to intern' }] }]} />
      <FormModal open={m === 'note'} onClose={() => setM(null)} title="Private note" description="Only administrators can ever see this." busy={note.isPending} onSubmit={async (v) => { await note.mutateAsync(v); setM(null); }} fields={[{ name: 'body', label: 'Note', type: 'textarea', required: true }]} />
    </div>
  );
}
