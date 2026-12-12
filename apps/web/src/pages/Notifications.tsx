import { Link } from 'react-router-dom';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/kit';

export default function Notifications() {
  const q = useGet<{ id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }[]>('/notifications');
  const readAll = useAct(() => api('/notifications/read-all', { method: 'POST' }), ['/notifications', 'unread']);
  const read = useAct((id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), ['/notifications', 'unread']);
  return (
    <div><PageHeader title="Notifications" action={<Button variant="secondary" onClick={() => readAll.mutate()}>Mark all read</Button>} />
      <Card>{!q.data?.length ? <EmptyState title="All caught up" body="Updates about tasks, feedback and approvals land here." /> : <ul className="divide-y divide-line">{q.data.map((n) => (
        <li key={n.id} className="flex items-start gap-3 p-4"><span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-accent'}`} /><div className="flex-1"><div className={n.readAt ? '' : 'font-semibold'}>{n.link ? <Link className="underline" to={n.link} onClick={() => read.mutate(n.id)}>{n.title}</Link> : n.title}</div>{n.body && <div className="text-sm text-muted">{n.body}</div>}<div className="text-xs text-muted">{fmtDate(n.createdAt)}</div></div></li>))}</ul>}</Card></div>
  );
}
