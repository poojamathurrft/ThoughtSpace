import * as DM from '@radix-ui/react-dropdown-menu';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';

interface N { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }
export default function BellMenu() {
  const qc = useQueryClient();
  const count = useQuery({ queryKey: ['unread'], queryFn: () => api<{ count: number }>('/notifications/unread-count'), refetchInterval: 60_000 });
  const list = useQuery({ queryKey: ['notifications'], queryFn: () => api<N[]>('/notifications'), staleTime: 15_000 });
  const n = count.data?.count ?? 0;
  const readAll = async () => { await api('/notifications/read-all', { method: 'POST' }); void qc.invalidateQueries({ queryKey: ['unread'] }); void qc.invalidateQueries({ queryKey: ['notifications'] }); };
  return (
    <DM.Root onOpenChange={(o) => o && void list.refetch()}>
      <DM.Trigger aria-label={`Notifications${n ? `, ${n} unread` : ''}`} className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-powder">
        <Bell size={18} />{n > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{n > 9 ? '9+' : n}</span>}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-50 w-80 max-w-[calc(100vw-1rem)] rounded-[12px] border border-line bg-surface shadow-soft">
          <div className="flex items-center justify-between border-b border-line px-3 py-2"><span className="font-semibold">Notifications</span><button onClick={() => void readAll()} className="text-xs text-brand-700 underline">Mark all read</button></div>
          <div className="max-h-80 overflow-y-auto">
            {!list.data?.length ? <p className="p-4 text-sm text-muted">You’re all caught up.</p> : list.data.slice(0, 8).map((x) => (
              <DM.Item key={x.id} asChild><Link to={x.link ?? '/notifications'} className="block border-b border-line/60 px-3 py-2 text-sm outline-none data-[highlighted]:bg-powder"><div className={x.readAt ? '' : 'font-semibold'}>{x.title}</div><div className="text-xs text-muted">{fmtDate(x.createdAt)}</div></Link></DM.Item>
            ))}
          </div>
          <Link to="/notifications" className="block px-3 py-2 text-center text-sm text-brand-700 underline">See all</Link>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
