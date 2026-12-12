import { auditLabel, fmtDateTime } from '@/lib/audit';
import { useState } from 'react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/kit';

function AddRow({ title, items, path, invalidate }: { title: string; items?: { id: string; name: string }[]; path: string; invalidate: string }) {
  const [v, setV] = useState(''); const add = useAct(() => api(path, { method: 'POST', body: { name: v } }), [invalidate], 'Added');
  return (<Card className="p-4"><h2 className="font-display text-lg font-semibold">{title}</h2><ul className="mt-1 text-sm">{items?.map((i) => <li key={i.id}>{i.name}</li>)}</ul>
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) add.mutate(undefined, { onSuccess: () => setV('') }); }}><Input aria-label={`Add to ${title}`} value={v} onChange={(e) => setV(e.target.value)} placeholder="Add…" /><Button size="sm">Add</Button></form></Card>);
}

export default function Settings() {
  const s = useGet<Record<string, number>>('/settings'); const audit = useGet<{ id: string; action: string; entityType: string; createdAt: string; actor?: { name: string } }[]>('/audit-logs');
  const set = useAct((v: { k: string; value: number }) => api(`/settings/${v.k}`, { method: 'PUT', body: { value: v.value } }), ['/settings', '/growth/settings'], 'Saved');
  const cats = useGet<any[]>('/task-categories'); const pc = useGet<any[]>('/point-categories'); const ec = useGet<any[]>('/reimbursements/categories'); const lt = useGet<any[]>('/leave/types'); const ac = useGet<any[]>('/activity-categories'); const kc = useGet<any[]>('/knowledge/categories');
  const rows: [string, string, string][] = [['growth.scaleMax', 'Growth scale maximum', 'Highest level in growth reviews'], ['review.intervalDays', 'Review interval (days)', 'How often reviews are due'], ['deadline.reminderDays', 'Deadline reminder (days before)', 'When due-soon emails go out']];
  return (
    <div><PageHeader title="Settings" sub="Everything here is yours to configure." />
      <Card className="mb-5 p-4"><h2 className="font-display text-lg font-semibold">Rules</h2><div className="mt-2 space-y-3">{rows.map(([k, l, h]) => (
        <form key={k} className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); set.mutate({ k, value: Number(new FormData(e.currentTarget).get('v')) }); }}>
          <div><label htmlFor={k} className="block text-sm font-semibold">{l}</label><span className="text-xs text-muted">{h}</span></div><Input id={k} name="v" type="number" min={1} defaultValue={s.data?.[k]} key={s.data?.[k]} className="w-24" /><Button size="sm" variant="secondary">Save</Button></form>))}</div></Card>
      <div className="mb-5 grid gap-4 md:grid-cols-3"><AddRow title="Task categories" items={cats.data} path="/task-categories" invalidate="/task-categories" /><AddRow title="Point reasons" items={pc.data} path="/point-categories" invalidate="/point-categories" /><AddRow title="Expense categories" items={ec.data} path="/reimbursements/categories" invalidate="/reimbursements/categories" />
        <AddRow title="Leave types" items={lt.data} path="/leave/types" invalidate="/leave/types" /><AddRow title="Activity types" items={ac.data} path="/activity-categories" invalidate="/activity-categories" /><AddRow title="Knowledge categories" items={kc.data} path="/knowledge/categories" invalidate="/knowledge/categories" /></div>
      <Card className="p-4"><h2 className="font-display text-lg font-semibold">Audit history</h2><ul className="mt-2 max-h-80 overflow-y-auto text-sm">{audit.data?.map((a) => <li key={a.id} className="border-b border-line/60 py-1">{fmtDateTime(a.createdAt)} · {a.actor?.name ?? 'System'} · {auditLabel(a.action)}</li>)}</ul></Card></div>
  );
}
