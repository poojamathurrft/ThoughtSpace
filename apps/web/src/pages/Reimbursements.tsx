import { useState } from 'react';
import { Plus, Receipt } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { uploadFile } from '@/lib/upload';
import { fmtDate, inr, isoToday, toPaise } from '@/lib/format';
import { useToast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Status } from '@/components/ui/kit';

interface R { id: string; title: string; requestedPaise: number; approvedPaise: number | null; paidPaise: number; status: string; expenseDate: string; adminNote: string | null; requester: { name: string }; category?: { name: string } | null; project?: { name: string } | null; payments: { id: string; method: string; reference: string | null; paidOn: string; amountPaise: number }[] }
interface S { pending: { count: number; paise: number }; approved: { count: number; paise: number }; outstandingPaise: number; paid: { count: number; paise: number }; monthly: { month: string; paise: number }[] }

export default function Reimbursements() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const toast = useToast(); const [m, setM] = useState<'new' | { pay: R } | { reject: R } | null>(null); const [file, setFile] = useState<File | null>(null); const [busy, setBusy] = useState(false);
  const q = useGet<R[]>('/reimbursements'); const sum = useGet<S>(admin ? '/reimbursements/summary' : null); const cats = useGet<{ id: string; name: string }[]>('/reimbursements/categories'); const projects = useGet<{ id: string; name: string }[]>('/projects');
  const inv = ['/reimbursements', '/reimbursements/summary', 'dashboard'];
  const review = useAct((id: string) => api(`/reimbursements/${id}/review`, { method: 'POST' }), inv);
  const decide = useAct((v: { id: string; approve: boolean; note?: string }) => api(`/reimbursements/${v.id}/decide`, { method: 'POST', body: { approve: v.approve, note: v.note } }), inv, 'Decision saved');
  const pay = useAct((v: { id: string; method: string; reference?: string; paidOn: string }) => api(`/reimbursements/${v.id}/pay`, { method: 'POST', body: v }), inv, 'Payment recorded');
  const open = async (id: string) => { const d = await api<{ receiptUrl: string | null }>(`/reimbursements/${id}`); if (d.receiptUrl) window.open(d.receiptUrl, '_blank', 'noopener'); else toast('Receipt storage is not configured', 'error'); };
  const submit = async (v: Record<string, string>) => {
    const paise = toPaise(v.amount); if (!paise) return toast('Enter a valid amount like 250.50', 'error'); if (!file) return toast('A receipt is required', 'error');
    setBusy(true);
    try { const key = await uploadFile('receipt', file); await api('/reimbursements', { method: 'POST', body: { title: v.title, amountPaise: paise, expenseDate: v.date, categoryId: v.categoryId || undefined, projectId: v.projectId || undefined, description: v.description || undefined, receiptKey: key, receiptName: file.name, receiptMime: file.type } });
      toast('Submitted for review'); setM(null); setFile(null); void q.refetch(); void sum.refetch(); }
    catch (e) { toast(e instanceof ApiError ? e.message : 'Upload failed', 'error'); } finally { setBusy(false); }
  };
  return (
    <div>
      <PageHeader title="Reimbursements" sub={admin ? 'Review expenses and record payments.' : 'Paid for something for the cafe? Upload the bill here.'} action={!admin && <Button onClick={() => setM('new')}><Plus size={16} />New request</Button>} />
      {admin && sum.data && <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Pending review', `${sum.data.pending.count} · ${inr(sum.data.pending.paise)}`], ['Approved', inr(sum.data.approved.paise)], ['Outstanding to pay', inr(sum.data.outstandingPaise)], ['Paid', inr(sum.data.paid.paise)]].map(([a, b]) => <Card key={a} className="p-4"><div className="text-sm text-muted">{a}</div><div className="mt-1 text-xl font-bold tabular-nums">{b}</div></Card>)}</div>}
      {admin && !!sum.data?.monthly.length && <Card className="mb-5 p-4"><h2 className="font-display text-lg font-semibold">Monthly totals</h2><ul className="mt-1 text-sm">{sum.data.monthly.map((x) => <li key={x.month} className="tabular-nums">{x.month}: {inr(x.paise)}</li>)}</ul></Card>}
      <Card>{!q.data?.length ? <EmptyState title="No requests yet" body={admin ? 'Requests from the team will appear here.' : 'Submit a bill and Pooja will review it.'} /> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Reimbursement requests</caption><thead><tr className="border-b border-line text-left text-muted"><th className="p-3">Date</th>{admin && <th>Who</th>}<th>Expense</th><th className="text-right">Amount</th><th className="text-right">Paid</th><th className="pl-4">Status</th><th /></tr></thead>
          <tbody>{q.data.map((r) => <tr key={r.id} className="border-b border-line/60 align-top"><td className="p-3 whitespace-nowrap">{fmtDate(r.expenseDate)}</td>{admin && <td>{r.requester.name}</td>}<td><div className="font-semibold">{r.title}</div><div className="text-xs text-muted">{r.category?.name}{r.project ? ` · ${r.project.name}` : ''}</div>{r.adminNote && <div className="text-xs">Note: {r.adminNote}</div>}{r.payments.map((p) => <div key={p.id} className="text-xs text-muted">{p.method} {fmtDate(p.paidOn)} {p.reference ?? ''}</div>)}</td>
            <td className="text-right font-bold tabular-nums">{inr(r.requestedPaise)}</td><td className="text-right tabular-nums">{inr(r.paidPaise)}</td><td className="pl-4"><Status s={r.status} /></td>
            <td className="space-x-1 whitespace-nowrap p-3 text-right"><Button size="sm" variant="ghost" onClick={() => void open(r.id)}><Receipt size={14} />Receipt</Button>
              {admin && r.status === 'SUBMITTED' && <Button size="sm" variant="secondary" onClick={() => review.mutate(r.id)}>Start review</Button>}
              {admin && ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) && <><Button size="sm" onClick={() => decide.mutate({ id: r.id, approve: true })}>Approve</Button><Button size="sm" variant="secondary" onClick={() => setM({ reject: r })}>Reject</Button></>}
              {admin && r.status === 'APPROVED' && <Button size="sm" onClick={() => setM({ pay: r })}>Record payment</Button>}</td></tr>)}</tbody></table></div>)}</Card>
      <FormModal open={m === 'new'} onClose={() => setM(null)} title="New reimbursement" description="Amounts are in rupees; a receipt is required." busy={busy} submitLabel="Submit request" onSubmit={submit}
        fields={[{ name: 'title', label: 'Expense', required: true }, { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, placeholder: '250.50' }, { name: 'date', label: 'Date', type: 'date', required: true, defaultValue: isoToday() }, { name: 'categoryId', label: 'Category', type: 'select', options: cats.data?.map((c) => ({ value: c.id, label: c.name })) }, { name: 'projectId', label: 'Project', type: 'select', options: projects.data?.map((c) => ({ value: c.id, label: c.name })) }, { name: 'description', label: 'Description', type: 'textarea' }]} />
      {m === 'new' && <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-[12px] border border-line bg-surface p-3 shadow-soft"><label className="text-sm font-semibold">Receipt (PDF/JPG/PNG, ≤10 MB) <input aria-label="Receipt file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-1 block text-sm" /></label></div>}
      <FormModal open={!!m && typeof m === 'object' && 'pay' in m} onClose={() => setM(null)} title="Record payment" description={m && typeof m === 'object' && 'pay' in m ? `${m.pay.title} — ${inr((m.pay.approvedPaise ?? 0) - m.pay.paidPaise)} outstanding` : ''} onSubmit={async (v) => { await pay.mutateAsync({ id: (m as any).pay.id, method: v.method, reference: v.reference || undefined, paidOn: v.paidOn }); setM(null); }}
        fields={[{ name: 'method', label: 'Method', type: 'select', required: true, defaultValue: 'UPI', options: [{ value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }] }, { name: 'reference', label: 'UPI / transaction reference' }, { name: 'paidOn', label: 'Paid on', type: 'date', required: true, defaultValue: isoToday() }]} />
      <FormModal open={!!m && typeof m === 'object' && 'reject' in m} onClose={() => setM(null)} title="Reject request" onSubmit={async (v) => { await decide.mutateAsync({ id: (m as any).reject.id, approve: false, note: v.note }); setM(null); }} fields={[{ name: 'note', label: 'Reason (shared with intern)', type: 'textarea', required: true }]} />
    </div>
  );
}
