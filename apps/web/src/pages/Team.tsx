import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Copy, Link2, UserPlus } from 'lucide-react';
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

interface Link { name: string; kind: 'INVITE' | 'PASSWORD_RESET'; url: string; expiresInHours: number }
function LinkDialog({ link, onClose }: { link: Link | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(link!.url); setCopied(true); } catch { setCopied(false); } };
  return (
    <Modal open={!!link} onOpenChange={(o) => { if (!o) { setCopied(false); onClose(); } }} title={link?.kind === 'INVITE' ? `Invite link for ${link.name}` : `Password reset link for ${link?.name}`}
      description={link ? `Send it only to ${link.name}. It works once and expires in ${link.expiresInHours === 1 ? '1 hour' : `${link.expiresInHours / 24} days`}. Making a new link cancels this one.` : undefined}>
      {link && <div className="space-y-3">
        <label className="block text-sm font-semibold" htmlFor="lnk">Link</label>
        <Input id="lnk" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
        <Button className="w-full" onClick={copy}><Copy className="h-4 w-4" aria-hidden /> {copied ? 'Copied' : 'Copy link'}</Button>
        <p role="status" className="text-sm text-muted">{copied ? 'Copied. Paste it into WhatsApp.' : ''}</p>
      </div>}
    </Modal>
  );
}

export default function Team() {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const { user: me } = useAuth();
  const q = useQuery({ queryKey: ['users'], queryFn: () => api<Member[]>('/users?includeInactive=true') });
  const [msg, setMsg] = useState(''); const [link, setLink] = useState<Link | null>(null);
  const getLink = useMutation({ mutationFn: (u: Member) => api<Omit<Link, 'name'>>(`/users/${u.id}/access-link`, { method: 'POST' }).then((r) => ({ ...r, name: u.name })), onSuccess: (l) => { setMsg(''); setLink(l); }, onError: (e) => setMsg(e instanceof ApiError ? e.message : 'Could not create link') });
  const del = useMutation({ mutationFn: (u: Member) => api(`/users/${u.id}`, { method: 'DELETE' }), onSuccess: () => { setMsg(''); qc.invalidateQueries({ queryKey: ['users'] }); }, onError: (e) => setMsg(e instanceof ApiError ? e.message : 'Could not delete') });
  const remove = (u: Member) => { if (window.confirm(`Permanently delete ${u.name} (${u.email})? This cannot be undone.`)) del.mutate(u); };
  const toggle = useMutation({ mutationFn: (u: Member) => api(`/users/${u.id}/${u.isActive ? 'deactivate' : 'reactivate'}`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }) });
  return (
    <div>
      <div className="mb-6 flex items-end justify-between"><div><h1 className="font-display text-3xl font-semibold">Team</h1><p className="text-sm text-muted">Accounts keep all history when deactivated.</p></div>
        <Button onClick={() => setOpen(true)}><UserPlus size={16} />Add intern</Button></div>
      <LinkDialog link={link} onClose={() => setLink(null)} />
      {msg && <p role="alert" className="mb-3 text-sm text-danger">{msg}</p>}
      <Card>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.isError ? <ErrorState message="Could not load team" retry={() => void q.refetch()} />
          : !q.data?.length ? <EmptyState title="No team members yet" body="Invite your first intern. They'll get an email to set a password." />
          : <ul className="divide-y divide-line">{q.data.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.name}</div><div className="truncate text-sm text-muted">{u.email}</div></div>
              <Badge>{u.role.name}</Badge><Badge tone={u.isActive ? 'ok' : 'danger'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>
              {u.isActive && u.role.key !== 'ADMIN' && <Button variant="secondary" size="sm" disabled={getLink.isPending} onClick={() => getLink.mutate(u)}><Link2 className="h-4 w-4" aria-hidden /> {u.lastLoginAt ? 'Reset link' : 'Invite link'}</Button>}
              {u.id !== me?.id && <Button variant="secondary" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(u)}>{u.isActive ? 'Deactivate' : 'Reactivate'}</Button>}
              {u.id !== me?.id && !u.isActive && <Button variant="secondary" size="sm" disabled={del.isPending} onClick={() => remove(u)}>Delete</Button>}
            </li>))}</ul>}
      </Card>
      <Modal open={open} onOpenChange={setOpen} title="Add intern" description="An invite email lets them set their own password. You can also copy an invite link from the list."><InviteForm onDone={() => setOpen(false)} /></Modal>
    </div>
  );
}
