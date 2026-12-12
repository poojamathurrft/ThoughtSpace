import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Clock, CalendarClock, Send } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate, hours, isoToday, label } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Textarea, FormModal, Progress, Status, Select, Collapsible } from '@/components/ui/kit';
import type { TaskRow } from './Tasks';

interface Detail extends TaskRow { description: string | null; startDate: string | null; estimatedMinutes: number | null; createdById: string;
  subtasks: TaskRow[]; comments: { id: string; body: string; createdAt: string; editedAt: string | null; author: { id: string; name: string } }[];
  history: { id: string; toStatus: string; createdAt: string; changedBy: { name: string }; assignment?: { user: { name: string } } | null }[];
  extensions: { id: string; proposedDate: string; reason: string; status: string; requester: { name: string } }[];
  timeEntries: { id: string; workDate: string; minutes: number; description: string | null; user: { name: string } }[] }

export default function TaskDetail() {
  const { id } = useParams(); const { user } = useAuth(); const admin = user!.role === 'ADMIN';
  const q = useGet<Detail>(`/tasks/${id}`, ['task', id]); const [modal, setModal] = useState<'time' | 'ext' | 'sub' | 'assign' | 'due' | null>(null); const [comment, setComment] = useState('');
  const people = useGet<{ id: string; name: string; role: { key: string }; isActive: boolean }[]>(admin ? '/users' : null);
  const inv = ['task', 'tasks', 'dashboard', 'extensions'];
  const mine = q.data?.assignments.find((a) => a.userId === user!.id);
  const setProg = useAct((b: { status?: string; progress?: number }) => api(`/tasks/${id}/my-progress`, { method: 'PATCH', body: b }), inv);
  const addTime = useAct((v: Record<string, string>) => api(`/tasks/${id}/time`, { method: 'POST', body: { workDate: v.workDate, minutes: Math.round(Number(v.hours || 0) * 60 + Number(v.minutes || 0)), description: v.description || undefined } }), inv, 'Time logged');
  const ext = useAct((v: Record<string, string>) => api(`/tasks/${id}/extensions`, { method: 'POST', body: { proposedDate: v.proposedDate, reason: v.reason } }), inv, 'Request sent to Pooja');
  const sub = useAct((v: Record<string, string>) => api('/tasks', { method: 'POST', body: { title: v.title, parentId: id, ...(admin && v.dueDate ? { dueDate: v.dueDate } : {}), ...(admin ? { assigneeIds: q.data?.assignments.map((a) => a.userId) } : {}) } }), inv, 'Subtask added');
  const post = useAct(() => api(`/tasks/${id}/comments`, { method: 'POST', body: { body: comment } }), inv);
  const assign = useAct((v: Record<string, string>) => api(`/tasks/${id}/assignees`, { method: 'PUT', body: { userIds: v.userId ? [...(q.data?.assignments.filter((a) => a.status !== 'CANCELLED').map((a) => a.userId) ?? []), v.userId] : [] } }), inv, 'Assignees updated');
  const patch = useAct((b: object) => api(`/tasks/${id}`, { method: 'PATCH', body: b }), inv, 'Task updated');
  const decide = useAct((v: { id: string; approve: boolean }) => api(`/extensions/${v.id}/decide`, { method: 'POST', body: { approve: v.approve } }), inv, 'Decision saved');

  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError || !q.data) return <ErrorState message="Task not found or not available to you" />;
  const t = q.data;
  return (
    <div className="space-y-6">
      <Link to="/tasks" className="text-sm text-muted underline">← Tasks</Link>
      <div>
        <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-3xl font-semibold">{t.title}</h1><Status s={t.status} />{t.isProposed && <Badge tone="warn">Proposed</Badge>}</div>
        <p className="mt-1 text-sm text-muted">Due {fmtDate(t.dueDate)} · {label(t.priority)} priority{t.project ? ` · ${t.project.name}` : ''}{t.category ? ` · ${t.category.name}` : ''}</p>
        {t.description && <p className="mt-3 max-w-2xl whitespace-pre-wrap">{t.description}</p>}
      </div>

      {admin && (
        <Card className="flex flex-wrap items-center gap-2 p-4">
          {t.isProposed && <Button size="sm" onClick={() => patch.mutate({ accept: true })}>Accept proposal</Button>}
          <Button size="sm" variant="secondary" onClick={() => setModal('due')}>Change deadline</Button><Button size="sm" variant="secondary" onClick={() => setModal('assign')}>Add assignee</Button>
          <Select aria-label="Task status" className="w-40" value={t.status} onChange={(e) => patch.mutate({ status: e.target.value })}>{['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD', 'CANCELLED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        </Card>
      )}

      <section aria-label="Assignees" className="grid gap-3 sm:grid-cols-2">
        {t.assignments.filter((a) => a.status !== 'CANCELLED').map((a) => (
          <Card key={a.userId} className="p-4"><div className="flex items-center justify-between"><span className="font-semibold">{a.user.name}</span><motion.span key={a.status} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Status s={a.status} /></motion.span></div>
            <div className="mt-2"><Progress hue="turq" value={a.progress} label={`${a.user.name} progress`} /></div>
            {a.userId === user!.id && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Select aria-label="My status" className="w-40" value={a.status} onChange={(e) => setProg.mutate({ status: e.target.value })}>{['ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
                <input aria-label="My progress percent" type="range" min={0} max={100} step={5} defaultValue={a.progress} onMouseUp={(e) => setProg.mutate({ progress: Number(e.currentTarget.value) })} onKeyUp={(e) => setProg.mutate({ progress: Number(e.currentTarget.value) })} onTouchEnd={(e) => setProg.mutate({ progress: Number(e.currentTarget.value) })} className="accent-plum" />
              </div>)}
          </Card>))}
      </section>

      {mine && <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setModal('time')}><Clock size={16} />Log time</Button><Button variant="secondary" onClick={() => setModal('ext')}><CalendarClock size={16} />Ask for more time</Button></div>}

      <Card className="p-4"><div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Subtasks</h2>{(admin || mine) && <Button size="sm" variant="secondary" onClick={() => setModal('sub')}>Add subtask</Button>}</div>
        {t.subtasks.length ? <ul className="mt-2 text-sm">{t.subtasks.map((s) => <li key={s.id} className="flex items-center gap-2 py-1"><Link className="underline" to={`/tasks/${s.id}`}>{s.title}</Link><Status s={s.status} /></li>)}</ul> : <p className="mt-1 text-sm text-muted">No subtasks.</p>}</Card>

      {t.extensions.length > 0 && <Card className="p-4"><h2 className="font-display text-lg font-semibold">Deadline requests</h2><ul className="mt-2 space-y-2 text-sm">{t.extensions.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-2"><span>{e.requester.name} → {fmtDate(e.proposedDate)}: “{e.reason}”</span><Status s={e.status} />
          {admin && e.status === 'PENDING' && <><Button size="sm" onClick={() => decide.mutate({ id: e.id, approve: true })}>Approve</Button><Button size="sm" variant="secondary" onClick={() => decide.mutate({ id: e.id, approve: false })}>Decline</Button></>}</li>))}</ul></Card>}

      <Card className="p-4"><h2 className="font-display text-lg font-semibold">Time logged</h2>
        {t.timeEntries.length ? <><ul className="mt-2 text-sm">{t.timeEntries.map((e) => <li key={e.id} className="py-1">{fmtDate(e.workDate)} · {e.user.name} · <strong>{hours(e.minutes)}</strong>{e.description ? ` — ${e.description}` : ''}</li>)}</ul><p className="mt-2 text-sm font-semibold">Total {hours(t.timeEntries.reduce((s, e) => s + e.minutes, 0))}</p></> : <p className="mt-1 text-sm text-muted">No time logged yet.</p>}</Card>

      <Card className="p-4"><h2 className="font-display text-lg font-semibold">Discussion</h2>
        <ul className="mt-2 space-y-3">{t.comments.map((c) => <li key={c.id} className="text-sm"><span className="font-semibold">{c.author.name}</span> <span className="text-muted">{fmtDate(c.createdAt)}{c.editedAt ? ' · edited' : ''}</span><p className="whitespace-pre-wrap">{c.body}</p></li>)}</ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) { post.mutate(undefined, { onSuccess: () => setComment('') }); } }}>
          <Textarea aria-label="Add a comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" /><Button aria-label="Send comment" size="icon" className="self-end"><Send size={16} /></Button></form></Card>

      <Card className="p-4"><Collapsible title={<span className="font-display text-lg">History</span>}><ul className="pb-2 text-sm">{t.history.map((h) => <li key={h.id} className="py-0.5">{fmtDate(h.createdAt)} — {h.assignment ? h.assignment.user.name + ': ' : ''}{label(h.toStatus)} <span className="text-muted">({h.changedBy.name})</span></li>)}</ul></Collapsible></Card>

      <FormModal open={modal === 'time'} onClose={() => setModal(null)} title="Log time" busy={addTime.isPending} onSubmit={async (v) => { await addTime.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'workDate', label: 'Date', type: 'date', required: true, defaultValue: isoToday() }, { name: 'hours', label: 'Hours', type: 'number', defaultValue: '0' }, { name: 'minutes', label: 'Minutes', type: 'number', defaultValue: '30' }, { name: 'description', label: 'What did you do?', type: 'textarea' }]} />
      <FormModal open={modal === 'ext'} onClose={() => setModal(null)} title="Ask for more time" description="Pooja decides whether to move the deadline." busy={ext.isPending} onSubmit={async (v) => { await ext.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'proposedDate', label: 'New date', type: 'date', required: true }, { name: 'reason', label: 'Reason', type: 'textarea', required: true }]} />
      <FormModal open={modal === 'sub'} onClose={() => setModal(null)} title="Add subtask" busy={sub.isPending} onSubmit={async (v) => { await sub.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'title', label: 'Title', required: true }, ...(admin ? [{ name: 'dueDate', label: 'Due date', type: 'date' as const }] : [])]} />
      <FormModal open={modal === 'assign'} onClose={() => setModal(null)} title="Add assignee" busy={assign.isPending} onSubmit={async (v) => { await assign.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'userId', label: 'Person', type: 'select', required: true, options: people.data?.filter((p) => p.isActive && p.role.key !== 'ADMIN').map((p) => ({ value: p.id, label: p.name })) }]} />
      <FormModal open={modal === 'due'} onClose={() => setModal(null)} title="Change deadline" busy={patch.isPending} onSubmit={async (v) => { await patch.mutateAsync({ dueDate: v.dueDate }); setModal(null); }}
        fields={[{ name: 'dueDate', label: 'Due date', type: 'date', required: true }]} />
    </div>
  );
}
