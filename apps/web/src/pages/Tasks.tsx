import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Repeat } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate, label } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/card';
import { HUE_CLASS, hueFor } from '@/lib/brand';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Progress, Status } from '@/components/ui/kit';

export interface TaskRow { id: string; title: string; status: string; priority: string; dueDate: string | null; isProposed: boolean; category?: { name: string } | null; project?: { name: string } | null;
  assignments: { userId: string; status: string; progress: number; user: { name: string } }[]; _count: { subtasks: number; comments: number } }
interface Person { id: string; name: string; role: { key: string }; isActive: boolean }

export function TaskList({ rows }: { rows: TaskRow[] }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <ul className="divide-y divide-line">
      {rows.map((t) => {
        const avg = t.assignments.length ? Math.round(t.assignments.reduce((s, a) => s + a.progress, 0) / t.assignments.length) : 0;
        const overdue = t.dueDate && t.dueDate.slice(0, 10) < today && !['COMPLETED', 'CANCELLED'].includes(t.status);
        return (
          <li key={t.id}><Link to={`/tasks/${t.id}`} className="block rounded-lg p-4 transition-colors hover:bg-powder/60">
            <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{t.title}</span><Status s={t.status} />{t.isProposed && <Status s="PENDING" />}{overdue && <span className="text-xs font-semibold text-danger">Overdue</span>}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>Due {fmtDate(t.dueDate)}</span>{t.project && <span className="inline-flex items-center gap-1"><span aria-hidden className={`h-2 w-2 rounded-full ${HUE_CLASS[hueFor(t.project.name)].dot}`} />{t.project.name}</span>}{t.category && <Badge tone={hueFor(t.category.name)}>{t.category.name}</Badge>}<span>{label(t.priority)} priority</span>
              {t.assignments.length > 0 && <span>{t.assignments.map((a) => a.user.name).join(', ')}</span>}
            </div>
            <div className="mt-2 max-w-xs"><Progress value={avg} label={`${t.title} progress`} /></div>
          </Link></li>
        );
      })}
    </ul>
  );
}

export default function Tasks() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN';
  const [tab, setTab] = useState(admin ? 'all' : 'mine'); const [open, setOpen] = useState(false);
  const q = useGet<TaskRow[]>(`/tasks${tab === 'team' ? '?scope=team' : tab === 'proposed' ? '?scope=proposed' : ''}`);
  const cats = useGet<{ id: string; name: string }[]>('/task-categories'); const projects = useGet<{ id: string; name: string }[]>('/projects');
  const people = useGet<Person[]>(admin ? '/users' : null);
  const create = useAct((v: Record<string, string>) => api('/tasks', { method: 'POST', body: admin ? {
    title: v.title, description: v.description || undefined, categoryId: v.categoryId || undefined, projectId: v.projectId || undefined, priority: v.priority || undefined, dueDate: v.dueDate || undefined, isTeamShared: v.isTeamShared === 'yes',
    assigneeIds: v.assigneeId ? [v.assigneeId] : [], recurrence: v.repeat ? { frequency: v.repeat } : undefined, startDate: v.repeat ? v.dueDate || undefined : undefined,
  } : { title: v.title, description: v.description || undefined, categoryId: v.categoryId || undefined, projectId: v.projectId || undefined } }), ['tasks', '/tasks', '/tasks?scope=team', '/tasks?scope=proposed'], admin ? 'Task created' : 'Task proposed for Pooja to review');
  const tabs = admin ? [['all', 'All'], ['proposed', 'Proposed']] : [['mine', 'My tasks'], ['team', 'Team tasks']];
  return (
    <div>
      <PageHeader title={admin ? 'Tasks' : 'My tasks'} sub={admin ? 'Assign work, set deadlines, track progress.' : 'Your work, plus anything shared with the team.'} action={<Button onClick={() => setOpen(true)}><Plus size={16} />{admin ? 'New task' : 'Propose a task'}</Button>} />
      <div role="tablist" className="mb-4 flex gap-2">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-plum text-white' : 'bg-surface border border-line hover:bg-powder'}`}>{l}</button>)}</div>
      <Card>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div> : q.isError ? <ErrorState message="Could not load tasks" retry={() => void q.refetch()} />
          : !q.data?.length ? <EmptyState title="No tasks here yet" body={admin ? 'Create a task and assign it to an intern.' : 'Nothing assigned right now. You can propose a task for Pooja to review.'} /> : <TaskList rows={q.data} />}
      </Card>
      {admin && <RecurringList />}
      <FormModal open={open} onClose={() => setOpen(false)} title={admin ? 'New task' : 'Propose a task'} description={admin ? undefined : 'Pooja sets deadlines and assignments after reviewing.'} busy={create.isPending}
        onSubmit={async (v) => { await create.mutateAsync(v); setOpen(false); }}
        fields={[{ name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'categoryId', label: 'Category', type: 'select', options: cats.data?.map((c) => ({ value: c.id, label: c.name })) },
          { name: 'projectId', label: 'Project', type: 'select', options: projects.data?.map((c) => ({ value: c.id, label: c.name })) },
          ...(admin ? [
            { name: 'assigneeId', label: 'Assign to', type: 'select' as const, options: people.data?.filter((p) => p.isActive && p.role.key !== 'ADMIN').map((p) => ({ value: p.id, label: p.name })) },
            { name: 'priority', label: 'Priority', type: 'select' as const, defaultValue: 'MEDIUM', options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => ({ value: p, label: label(p) })) },
            { name: 'dueDate', label: 'Due date (or first occurrence)', type: 'date' as const },
            { name: 'repeat', label: 'Repeats', type: 'select' as const, options: [{ value: 'DAILY', label: 'Daily' }, { value: 'WEEKLY', label: 'Weekly' }, { value: 'MONTHLY', label: 'Monthly' }] },
            { name: 'isTeamShared', label: 'Visible to whole team', type: 'select' as const, options: [{ value: 'yes', label: 'Yes' }] },
          ] : [])]} />
    </div>
  );
}

function RecurringList() {
  const q = useGet<{ id: string; title: string; recurrenceRule: { frequency: string; interval: number } }[]>('/tasks/recurring');
  if (!q.data?.length) return null;
  return (
    <Card className="mt-6 p-4"><h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold"><Repeat size={16} />Recurring templates</h2>
      <ul className="text-sm">{q.data.map((t) => <li key={t.id} className="py-1">{t.title} — every {t.recurrenceRule.interval > 1 ? t.recurrenceRule.interval + ' ' : ''}{label(t.recurrenceRule.frequency).toLowerCase()}</li>)}</ul>
      <p className="mt-2 text-xs text-muted">New instances are generated automatically each day.</p></Card>
  );
}
