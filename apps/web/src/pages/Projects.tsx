import { HUE_CLASS, hueFor } from '@/lib/brand';
import { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Status, Collapsible } from '@/components/ui/kit';

interface P { id: string; name: string; description: string | null; status: string; startDate: string | null; endDate: string | null; entity?: { name: string } | null; owner: { name: string }; members: { userId: string; user: { name: string } }[]; _count: { tasks: number } }

export default function Projects() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const [open, setOpen] = useState(false); const [memberOf, setMemberOf] = useState<P | null>(null);
  const q = useGet<P[]>('/projects'); const people = useGet<{ id: string; name: string; role: { key: string }; isActive: boolean }[]>(admin ? '/users' : null); const ents = useGet<{ id: string; name: string }[]>('/entities');
  const create = useAct((v: Record<string, string>) => api('/projects', { method: 'POST', body: { name: v.name, description: v.description || undefined, startDate: v.startDate || undefined, endDate: v.endDate || undefined, entityId: v.entityId || undefined } }), ['projects'], 'Project created');
  const addMember = useAct((v: { id: string; userId: string }) => api(`/projects/${v.id}/members/${v.userId}`, { method: 'POST' }), ['projects'], 'Member added');
  return (
    <div>
      <PageHeader title="Projects" sub="Ventures and initiatives, with their teams and tasks." action={admin && <Button onClick={() => setOpen(true)}><Plus size={16} />New project</Button>} />
      {q.isLoading ? <Skeleton className="h-32" /> : !q.data?.length ? <Card><EmptyState title="No projects yet" body={admin ? 'Create a project to group tasks, time and ideas.' : 'You haven’t been added to a project yet.'} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">{q.data.map((p) => (
          <Card key={p.id} className={`border-t-4 p-5 ${HUE_CLASS[hueFor(p.name)].edge}`}><div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><FolderKanban size={18} className={HUE_CLASS[hueFor(p.name)].ink} /><h2 className="font-display text-xl font-semibold">{p.name}</h2></div><Status s={p.status} /></div>
            {p.entity && <p className="text-xs uppercase tracking-wide text-muted">{p.entity.name}</p>}
            {p.description && <p className="mt-2 text-sm">{p.description}</p>}
            <p className="mt-2 text-sm text-muted">{fmtDate(p.startDate)} → {fmtDate(p.endDate)} · {p._count.tasks} tasks · owner {p.owner.name}</p>
            <Collapsible title={<span className="text-sm">Members ({p.members.length})</span>}><ul className="pb-2 text-sm">{p.members.map((m) => <li key={m.userId}>{m.user.name}</li>)}</ul>{admin && <Button size="sm" variant="secondary" onClick={() => setMemberOf(p)}>Add member</Button>}</Collapsible>
          </Card>))}</div>)}
      <FormModal open={open} onClose={() => setOpen(false)} title="New project" busy={create.isPending} onSubmit={async (v) => { await create.mutateAsync(v); setOpen(false); }}
        fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'entityId', label: 'Business / venture', type: 'select', options: ents.data?.map((e) => ({ value: e.id, label: e.name })) }, { name: 'startDate', label: 'Start', type: 'date' }, { name: 'endDate', label: 'End', type: 'date' }]} />
      <FormModal open={!!memberOf} onClose={() => setMemberOf(null)} title="Add member" onSubmit={async (v) => { await addMember.mutateAsync({ id: memberOf!.id, userId: v.userId }); setMemberOf(null); }}
        fields={[{ name: 'userId', label: 'Person', type: 'select', required: true, options: people.data?.filter((p) => p.isActive && p.role.key !== 'ADMIN').map((p) => ({ value: p.id, label: p.name })) }]} />
    </div>
  );
}
