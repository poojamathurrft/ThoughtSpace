import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CalendarDays, ListChecks, UserPlus, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { Card, Skeleton } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/motion';
import { EmptyState } from '@/components/ui/empty-state';
import { Flower, Hand, Squiggle, Washi } from '@/components/decor';
import { cn } from '@/lib/utils';

const GREET = ['A quiet Sunday — rest counts too.', 'A new week, a fresh start.', 'You’re making progress, one task at a time.', 'A little progress goes a long way.', 'Your ideas are growing!', 'Almost the weekend — nice work.', 'Look at everything you’ve accomplished.'];

function WeekStrip() {
  const today = new Date(); const start = new Date(today); start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  return (
    <ol aria-label="This week" className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {days.map((d) => { const now = d.toDateString() === today.toDateString(); return (
        <li key={d.toISOString()} aria-current={now ? 'date' : undefined}
          className={cn('rounded-[12px] border px-1 py-2 text-center transition-colors', now ? 'border-plum bg-plum text-white' : 'border-line bg-surface hover:bg-powder')}>
          <div className={cn('text-[11px] font-semibold uppercase tracking-wide', now ? 'text-white/90' : 'text-muted')}>{d.toLocaleDateString(undefined, { weekday: 'short' })}</div>
          <div className="text-lg font-bold">{d.getDate()}</div>
        </li>); })}
    </ol>
  );
}

const QUICK = [
  { to: '/team', label: 'Add an intern', icon: UserPlus, tone: 'bg-blush' },
  { to: '/tasks', label: 'Tasks', icon: ListChecks, tone: 'bg-lavender' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, tone: 'bg-butter' },
];

export default function Dashboard() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN';
  const team = useQuery({ queryKey: ['users'], enabled: admin, queryFn: () => api<{ isActive: boolean }[]>('/users') });
  const quote = GREET[new Date().getDay()];
  const quick = admin ? QUICK : QUICK.slice(1);
  return (
    <div className="space-y-6">
      <header className="relative">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Hello, {user!.name.split(' ')[0]}</h1>
        <Hand className="mt-0.5 block">{quote}</Hand>
        <Squiggle className="mt-2 max-w-xs" />
      </header>

      <section aria-label="Week at a glance"><WeekStrip /></section>

      <div className="grid gap-4 md:grid-cols-3">
        {admin && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} transition={{ duration: 0.18 }}>
            <Card className="relative h-full p-5"><Washi className="-top-2 left-5" />
              <div className="flex items-center gap-2 text-sm font-semibold text-muted"><Users size={16} />Active team members</div>
              <div className="mt-2 text-4xl font-bold text-brand-700">{team.isLoading ? <Skeleton className="h-10 w-12" /> : <AnimatedNumber value={team.data?.length ?? 0} />}</div>
            </Card>
          </motion.div>
        )}
        <Card className={cn('p-5', admin ? 'md:col-span-2' : 'md:col-span-3')}>
          <h2 className="font-display text-lg font-semibold">Quick actions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {quick.map(({ to, label, icon: Icon, tone }) => (
              <Link key={to} to={to} className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-700 transition-transform hover:-translate-y-0.5', tone)}><Icon size={16} />{label}</Link>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <EmptyState title="Your planner is ready" body="Deadlines, approvals, project progress and ideas will bloom here as soon as Tasks, Projects and Ideas go live. Nothing on this page is placeholder data." action={<Flower />} />
      </Card>
    </div>
  );
}
