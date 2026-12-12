import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/dialog';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';

interface Member { id: string; email: string; name: string; isActive: boolean; lastLoginAt: string | null; role: { key: string; name: string } }

function InviteForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient(); const [err, setErr] = useState('');
  const f = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(1, 'Required'), email: z.string().email('Enter a valid email') })) });
  const m = useMutation({ mutationFn: (b: { name: string; email: string }) => api('/users', { method: 'POST', body: { ...b, role: 'INTERN' } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['users'] }); onDone(); }, onError: (e) => setErr(e instanceof ApiError ? e.message : 'Failed') });
  return (
    <form className="space-y-4" onSubmit={f.handleSubmit((v) => m.mutate(v))}>
      <Field label="Name" htmlFor="n" error={f.formState.errors.name?.message}><Input id="n" {...f.register('name')} /></Field>
      <Field label="Email" htmlFor="e" error={f.formState.errors.email?.message}><Input id="e" type="email" {...f.register('email')} /></Field>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <Button className="w-full" disabled={m.isPending}>{m.isPending ? 'Sending…' : 'Create & send invite'}</Button>
    </form>
  );
}

export default function Team() {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const { user: me } = useAuth();
  const q = useQuery({ queryKey: ['users'], queryFn: () => api<Member[]>('/users?includeInactive=true') });
  const [msg, setMsg] = useState('');
  const del = useMutation({ mutationFn: (u: Member) => api(`/users/${u.id}`, { method: 'DELETE' }), onSuccess: () => { setMsg(''); qc.invalidateQueries({ queryKey: ['users'] }); }, onError: (e) => setMsg(e instanceof ApiError ? e.message : 'Could not delete') });
  const remove = (u: Member) => { if (window.confirm(`Permanently delete ${u.name} (${u.email})? This cannot be undone.`)) del.mutate(u); };
  const toggle = useMutation({ mutationFn: (u: Member) => api(`/users/${u.id}/${u.isActive ? 'deactivate' : 'reactivate'}`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }) });
  return (
    <div>
      <div className="mb-6 flex items-end justify-between"><div><h1 className="font-display text-3xl font-semibold">Team</h1><p className="text-sm text-muted">Accounts keep all history when deactivated.</p></div>
        <Button onClick={() => setOpen(true)}><UserPlus size={16} />Add intern</Button></div>
      {msg && <p role="alert" className="mb-3 text-sm text-danger">{msg}</p>}
      <Card>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.isError ? <ErrorState message="Could not load team" retry={() => void q.refetch()} />
          : !q.data?.length ? <EmptyState title="No team members yet" body="Invite your first intern. They'll get an email to set a password." />
          : <ul className="divide-y divide-line">{q.data.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.name}</div><div className="truncate text-sm text-muted">{u.email}</div></div>
              <Badge>{u.role.name}</Badge><Badge tone={u.isActive ? 'ok' : 'danger'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>
              {u.id !== me?.id && <Button variant="secondary" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(u)}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Button>}
              {u.id !== me?.id && !u.isActive && <Button variant="secondary" size="sm" disabled={del.isPending} onClick={() => remove(u)}>Delete</Button>}
            </li>))}</ul>}
      </Card>
      <Modal open={open} onOpenChange={setOpen} title="Add intern" description="An invite email lets them set their own password."><InviteForm onDone={() => setOpen(false)} /></Modal>
    </div>
  );
}
