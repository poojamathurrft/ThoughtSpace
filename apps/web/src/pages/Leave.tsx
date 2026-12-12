import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Status } from '@/components/ui/kit';

interface L { id: string; startDate: string; endDate: string; reason: string | null; status: string; adminComment: string | null; type?: { name: string } | null; user: { name: string } }
export default function Leave() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const [m, setM] = useState(false); const q = useGet<L[]>('/leave'); const types = useGet<{ id: string; name: string }[]>('/leave/types');
  const inv = ['/leave', 'dashboard', '/calendar'];
  const add = useAct((v: Record<string, string>) => api('/leave', { method: 'POST', body: { typeId: v.typeId || undefined, startDate: v.startDate, endDate: v.endDate, reason: v.reason || undefined, notes: v.notes || undefined } }), inv, 'Leave request sent');
  const decide = useAct((v: { id: string; approve: boolean }) => api(`/leave/${v.id}/decide`, { method: 'POST', body: { approve: v.approve } }), inv, 'Decision saved');
  const cancel = useAct((id: string) => api(`/leave/${id}/cancel`, { method: 'POST' }), inv, 'Leave cancelled');
  return (
    <div>
      <PageHeader title="Leave" sub="Paid, flexible, no fixed allowance." action={!admin && <Button onClick={() => setM(true)}><Plus size={16} />Request leave</Button>} />
      <Card>{!q.data?.length ? <EmptyState title="No leave requests" body={admin ? 'Requests will appear here.' : 'Need time off? Let Pooja know here.'} /> : <ul className="divide-y divide-line">{q.data.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><div className="font-semibold">{admin ? l.user.name + ' · ' : ''}{fmtDate(l.startDate)}{l.startDate !== l.endDate ? ` → ${fmtDate(l.endDate)}` : ''}</div><div className="text-sm text-muted">{l.type?.name}{l.reason ? ` · ${l.reason}` : ''}{l.adminComment ? ` · “${l.adminComment}”` : ''}</div></div>
          <Status s={l.status} />{admin && l.status === 'PENDING' && <><Button size="sm" onClick={() => decide.mutate({ id: l.id, approve: true })}>Approve</Button><Button size="sm" variant="secondary" onClick={() => decide.mutate({ id: l.id, approve: false })}>Decline</Button></>}
          {!admin && ['PENDING', 'APPROVED'].includes(l.status) && <Button size="sm" variant="ghost" onClick={() => cancel.mutate(l.id)}>Cancel</Button>}</li>))}</ul>}</Card>
      <FormModal open={m} onClose={() => setM(false)} title="Request leave" busy={add.isPending} onSubmit={async (v) => { await add.mutateAsync(v); setM(false); }} fields={[{ name: 'typeId', label: 'Type', type: 'select', options: types.data?.map((t) => ({ value: t.id, label: t.name })) }, { name: 'startDate', label: 'From', type: 'date', required: true }, { name: 'endDate', label: 'To', type: 'date', required: true }, { name: 'reason', label: 'Reason' }, { name: 'notes', label: 'Notes', type: 'textarea' }]} />
    </div>
  );
}
