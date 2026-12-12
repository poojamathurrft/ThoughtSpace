import { auditLabel, fmtDateTime } from '@/lib/audit';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CalendarDays, ListChecks, UserPlus } from 'lucide-react';
import { useGet } from '@/lib/hooks';
import { useAuth } from '@/auth/auth';
import { fmtDate, hours, inr } from '@/lib/format';
import { Card, Skeleton } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/motion';
import { EmptyState } from '@/components/ui/empty-state';
import { Peep } from '@/components/peep';
import { Icon3D } from '@/components/icon3d';
import { Hand, Squiggle, Washi } from '@/components/decor';
import { Progress, Status } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import { HUE_CLASS, type Hue } from '@/lib/brand';

const GREET = ['A quiet Sunday — rest counts too.', 'A new week, a fresh start.', 'You’re making progress, one task at a time.', 'A little progress goes a long way.', 'Your ideas are growing!', 'Almost the weekend — nice work.', 'Look at everything you’ve accomplished.'];

function WeekStrip() {
  const today = new Date(); const start = new Date(today); start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  return (<ol aria-label="This week" className="grid grid-cols-7 gap-1.5 sm:gap-2">{days.map((d) => { const now = d.toDateString() === today.toDateString(); return (
    <li key={d.toISOString()} aria-current={now ? 'date' : undefined} className={cn('rounded-[12px] border px-1 py-2 text-center', now ? 'border-plum bg-plum text-white' : 'border-line bg-surface')}>
      <div className={cn('text-[11px] font-semibold uppercase tracking-wide', now ? 'text-white/90' : 'text-muted')}>{d.toLocaleDateString(undefined, { weekday: 'short' })}</div><div className="text-lg font-bold">{d.getDate()}</div></li>); })}</ol>);
}
const Stat = ({ label, value, tone, i, hue = 'magenta' }: { label: string; value: number | string; tone?: string; i: number; hue?: Hue }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ y: -2 }}><Card className={cn('relative h-full border-t-4 p-4', HUE_CLASS[hue].edge)}><div className="text-sm font-semibold text-muted">{label}</div><div className={cn('mt-1 text-3xl font-bold', tone ?? HUE_CLASS[hue].ink)}>{typeof value === 'number' ? <AnimatedNumber value={value} /> : value}</div></Card></motion.div>
);
const Title = ({ children, hue }: { children: React.ReactNode; hue: Hue }) => <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', HUE_CLASS[hue].dot)} />{children}</h2>;

function Admin({ d }: { d: any }) {
  return (<>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat i={0} label="Interns" value={d.team} hue="magenta" /><Stat i={1} label="In progress" value={d.tasks.inProgress} hue="lime" /><Stat i={2} label="Assigned" value={d.tasks.assigned} hue="turq" /><Stat i={3} label="Completed" value={d.tasks.completed} hue="leaf" />
      <Stat i={4} label="Overdue" value={d.tasks.overdue} hue="coral" tone={d.tasks.overdue ? 'text-danger' : undefined} /><Stat i={5} label="Done this month" value={d.completedThisMonth} hue="leaf" /><Stat i={6} label="To pay (outstanding)" value={inr(d.outstandingPaise)} hue="coral" /><Stat i={7} label="Ideas to review" value={d.approvals.ideas} hue="magenta" /></div>
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="p-5"><Title hue="coral">Pending approvals</Title><ul className="mt-2 space-y-1 text-sm"><li><Link className="underline" to="/leave">Leave requests</Link>: <strong>{d.approvals.leave}</strong></li><li><Link className="underline" to="/reimbursements">Reimbursements</Link>: <strong>{d.approvals.reimbursements}</strong></li><li>Deadline extensions: <strong>{d.approvals.extensions}</strong></li></ul></Card>
      <Card className="p-5"><Title hue="turq">Upcoming deadlines</Title>{!d.approaching.length ? <p className="mt-2 text-sm text-muted">Nothing due in the next 7 days.</p> : <ul className="mt-2 text-sm">{d.approaching.map((t: any) => <li key={t.id} className="py-0.5"><Link className="underline" to={`/tasks/${t.id}`}>{t.title}</Link> · {fmtDate(t.dueDate)}</li>)}</ul>}</Card>
      <Card className="p-5"><Title hue="lime">Time by project (this month)</Title>{!d.timeByProject.length ? <p className="mt-2 text-sm text-muted">No time logged yet.</p> : <ul className="mt-2 text-sm">{d.timeByProject.map((t: any) => <li key={t.project} className="flex justify-between py-0.5"><span>{t.project}</span><strong>{hours(t.minutes)}</strong></li>)}</ul>}</Card>
      <Card className="p-5"><Title hue="magenta">Recent ideas</Title>{!d.recentIdeas.length ? <p className="mt-2 text-sm text-muted">No ideas yet.</p> : <ul className="mt-2 text-sm">{d.recentIdeas.map((i: any) => <li key={i.id} className="flex items-center gap-2 py-0.5"><Link className="underline" to={`/ideas/${i.id}`}>{i.title}</Link><Status s={i.status} /></li>)}</ul>}</Card>
      <Card className="p-5 lg:col-span-2"><Title hue="turq">Recent team activity</Title><ul className="mt-2 text-sm">{d.activity.map((a: any) => <li key={a.id} className="py-0.5"><span className="text-muted">{fmtDateTime(a.createdAt)}</span> · {a.actor?.name ?? 'System'} · {auditLabel(a.action)}</li>)}</ul></Card></div>
  </>);
}

function Intern({ d }: { d: any }) {
  return (<>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat i={0} label="Assigned" value={d.tasks.assigned} hue="turq" /><Stat i={1} label="In progress" value={d.tasks.inProgress} hue="lime" /><Stat i={2} label="Completed" value={d.tasks.completed} hue="leaf" /><Stat i={3} label="Overdue" value={d.tasks.overdue} hue="coral" tone={d.tasks.overdue ? 'text-danger' : undefined} /></div>
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="relative bg-gradient-to-br from-lime-wash via-butter to-coral-wash p-5"><Washi tone="blush" className="-top-2 right-6" /><Icon3D name="coin" size={56} className="absolute right-4 top-3" /><Title hue="coral">Points wallet</Title><div className="mt-1 text-4xl font-bold text-brand-700"><AnimatedNumber value={d.points.balance} /></div><p className="text-xs text-muted">{d.points.achievements} milestones unlocked · <Link className="underline" to="/points">open wallet</Link></p>
        <ul className="mt-2 text-sm">{d.points.recent.map((p: any) => <li key={p.id} className="flex justify-between py-0.5"><span className="truncate pr-2">{p.reason}</span><strong className={p.amount < 0 ? 'text-danger' : 'text-ok'}>{p.amount > 0 ? '+' : ''}{p.amount}</strong></li>)}</ul></Card>
      <Card className="p-5"><Title hue="turq">Upcoming deadlines</Title>{!d.upcoming.length ? <p className="mt-2 text-sm text-muted">Nothing due soon. Lovely.</p> : <ul className="mt-2 text-sm">{d.upcoming.map((t: any) => <li key={t.id} className="py-0.5"><Link className="underline" to={`/tasks/${t.id}`}>{t.title}</Link> · {fmtDate(t.dueDate)}</li>)}</ul>}<p className="mt-2 text-xs text-muted">Time logged so far: {hours(d.minutesLogged)}</p></Card>
      <Card className="p-5"><Title hue="leaf">Learning goals</Title>{!d.goals.length ? <p className="mt-2 text-sm text-muted">Add a goal in Learning Goals.</p> : <ul className="mt-2 space-y-2 text-sm">{d.goals.map((g: any) => <li key={g.id}>{g.title}<Progress hue="leaf" value={g.progress} label={g.title} /></li>)}</ul>}</Card>
      <Card className="p-5"><Title hue="magenta">Recent feedback</Title>{!d.feedback.length ? <p className="mt-2 text-sm text-muted">No feedback yet.</p> : <ul className="mt-2 text-sm">{d.feedback.map((f: any) => <li key={f.id} className="py-0.5"><Link className="underline" to="/feedback">{fmtDate(f.feedbackDate)}</Link> {f.strengths ? `— ${f.strengths.slice(0, 60)}` : ''}</li>)}</ul>}</Card>
      <Card className="p-5 lg:col-span-2"><Title hue="coral">Announcements</Title>{!d.announcements.length ? <p className="mt-2 text-sm text-muted">Nothing new.</p> : <ul className="mt-2 space-y-2 text-sm">{d.announcements.map((a: any) => <li key={a.id}><strong>{a.title}</strong> <span className="text-muted">{fmtDate(a.publishedAt)}</span><p>{a.body}</p></li>)}</ul>}</Card></div>
  </>);
}

export default function Dashboard() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN'; const q = useGet<any>('/dashboard', ['dashboard']);
  const QUICK = [{ to: '/team', label: 'Add an intern', icon: UserPlus, tone: 'bg-blush', admin: true }, { to: '/tasks', label: 'Tasks', icon: ListChecks, tone: 'bg-lavender' }, { to: '/calendar', label: 'Calendar', icon: CalendarDays, tone: 'bg-butter' }].filter((x) => !x.admin || admin);
  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4"><div><h1 className="font-display text-3xl font-semibold sm:text-4xl">Hello, {user!.name.split(' ')[0]}</h1><Hand className="mt-0.5 block">{GREET[new Date().getDay()]}</Hand><Squiggle className="mt-2 max-w-xs" /></div><Peep name={admin ? 'laptop' : 'welcome'} size={108} tone={admin ? 'lavender' : 'blush'} className="hidden sm:inline-flex" /></header>
      <section aria-label="Week at a glance"><WeekStrip /></section>
      <div className="flex flex-wrap gap-2">{QUICK.map(({ to, label, icon: Icon, tone }) => <Link key={to} to={to} className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-700 transition-transform hover:-translate-y-0.5', tone)}><Icon size={16} />{label}</Link>)}</div>
      {q.isLoading ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div> : q.data ? (admin ? <Admin d={q.data} /> : <Intern d={q.data} />) : <Card><EmptyState title="Couldn’t load your dashboard" body="Please refresh in a moment." /></Card>}
    </div>
  );
}
