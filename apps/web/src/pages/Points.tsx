import { useState } from 'react';
import { Gift, Wallet } from 'lucide-react';
import { useGet, useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { fmtDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal, PageHeader, Progress, Status } from '@/components/ui/kit';
import { AnimatedNumber } from '@/components/motion';
import { RewardBadge } from '@/components/art';
import { Icon3D } from '@/components/icon3d';

interface Tx { id: string; amount: number; type: string; reason: string; createdAt: string; category?: { name: string } | null; createdBy?: { name: string } }
interface Reward { id: string; kind: 'REDEEMABLE' | 'ACHIEVEMENT'; name: string; description: string | null; pointCost: number | null; threshold: number | null; isAvailable: boolean }
interface Wallet { balance: number; lifetime: number; recent: Tx[]; redemptions: { id: string; status: string; pointsSpent: number; createdAt: string; reward: Reward; user?: { name: string } }[]; achievements: { reward: Reward; unlockedAt: string }[]; rewards: Reward[] }
interface Person { id: string; name: string; role: { key: string }; isActive: boolean }

function Ledger({ rows }: { rows: Tx[] }) {
  if (!rows.length) return <EmptyState title="No point activity yet" body="Points Pooja awards will show up here with the reason." />;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Point transactions</caption>
      <thead><tr className="border-b border-line text-left text-muted"><th className="py-2 pr-3">Date</th><th className="pr-3">Reason</th><th className="pr-3">Type</th><th className="text-right">Points</th></tr></thead>
      <tbody>{rows.map((t) => <tr key={t.id} className="border-b border-line/60"><td className="py-2 pr-3 whitespace-nowrap">{fmtDate(t.createdAt)}</td><td className="pr-3">{t.reason}</td><td className="pr-3"><Status s={t.type} /></td><td className={`text-right font-bold tabular-nums ${t.amount < 0 ? 'text-danger' : 'text-ok'}`}>{t.amount > 0 ? '+' : ''}{t.amount}</td></tr>)}</tbody></table></div>
  );
}

function InternWallet() {
  const q = useGet<Wallet>('/points/wallet'); const board = useGet<{ id: string; name: string; balance: number; recent: number; nextReward: { name: string; cost: number } | null }[]>('/points/leaderboard');
  const redeem = useAct((id: string) => api(`/rewards/${id}/redeem`, { method: 'POST' }), ['/points/wallet', 'dashboard', '/rewards'], 'Reward requested — Pooja will confirm');
  if (q.isLoading || !q.data) return <Skeleton className="h-48" />;
  const w = q.data; const redeemable = w.rewards.filter((r) => r.kind === 'REDEEMABLE'); const achievements = w.rewards.filter((r) => r.kind === 'ACHIEVEMENT'); const unlocked = new Set(w.achievements.map((a) => a.reward.id));
  const next = redeemable.filter((r) => r.pointCost! > w.balance).sort((a, b) => a.pointCost! - b.pointCost!)[0];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="relative border-t-4 border-t-coral bg-gradient-to-br from-lime-wash via-butter to-coral-wash p-6 md:col-span-1"><Icon3D name="wallet" size={64} className="absolute right-3 top-3" /><div className="flex items-center gap-2 text-sm font-semibold text-muted"><Wallet size={16} />My points wallet</div>
          <div className="mt-2 text-5xl font-bold text-brand-700"><AnimatedNumber value={w.balance} /></div>
          {next ? <div className="mt-3"><Progress hue="coral" value={(w.balance / next.pointCost!) * 100} label="Progress to next reward" /><p className="mt-1 text-xs text-muted">{next.pointCost! - w.balance} points to {next.name}</p></div> : <p className="mt-3 text-xs text-muted">Keep going — every contribution counts.</p>}</Card>
        <Card className="p-5 md:col-span-2"><h2 className="font-display text-lg font-semibold">Recent activity</h2><Ledger rows={w.recent.slice(0, 6)} /></Card>
      </div>
      <Card className="p-5"><h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold"><Gift size={18} className="text-magenta" />Rewards</h2>
        {!redeemable.length ? <p className="text-sm text-muted">No rewards are available right now.</p> : <ul className="grid gap-3 sm:grid-cols-2">{redeemable.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-magenta/20 bg-magenta-wash p-3"><div><div className="font-semibold">{r.name}</div><div className="text-sm text-muted">{r.description}</div><div className="text-sm font-bold text-brand-700">{r.pointCost} points</div></div>
            <Button size="sm" disabled={w.balance < r.pointCost! || redeem.isPending} onClick={() => redeem.mutate(r.id)}>Redeem</Button></li>))}</ul>}</Card>
      <Card className="p-5"><h2 className="mb-3 font-display text-lg font-semibold">Milestones</h2>
        {!achievements.length ? <p className="text-sm text-muted">Pooja hasn’t set milestones yet.</p> : <div className="flex flex-wrap gap-4">{achievements.map((a) => <div key={a.id} className="flex flex-col items-center"><RewardBadge name={a.name} locked={!unlocked.has(a.id)} /><span className="text-xs text-muted">{unlocked.has(a.id) ? 'Unlocked' : `${a.threshold} pts`}</span></div>)}</div>}</Card>
      {w.redemptions.length > 0 && <Card className="p-5"><h2 className="mb-2 font-display text-lg font-semibold">Redemption history</h2><ul className="text-sm">{w.redemptions.map((r) => <li key={r.id} className="flex items-center gap-2 py-1">{fmtDate(r.createdAt)} · {r.reward.name} · {r.pointsSpent} pts <Status s={r.status} /></li>)}</ul></Card>}
      <Card className="p-5"><h2 className="font-display text-lg font-semibold">Team leaderboard</h2><p className="mb-2 text-xs text-muted">A friendly snapshot — growth is more than points.</p>
        <ol className="text-sm">{board.data?.map((r, i) => <li key={r.id} className="flex items-center justify-between border-b border-line/60 py-2"><span>{i + 1}. {r.name}</span><span className="tabular-nums"><strong>{r.balance}</strong> pts · {r.recent >= 0 ? '+' : ''}{r.recent} this month</span></li>)}</ol></Card>
    </div>
  );
}

function AdminPoints() {
  const people = useGet<Person[]>('/users'); const cats = useGet<{ id: string; name: string }[]>('/point-categories'); const rewards = useGet<Reward[]>('/rewards'); const reds = useGet<Wallet['redemptions']>('/redemptions?status=REQUESTED');
  const [modal, setModal] = useState<'award' | 'reward' | null>(null); const [sel, setSel] = useState(''); const interns = people.data?.filter((p) => p.isActive && p.role.key !== 'ADMIN') ?? [];
  const ledger = useGet<Tx[]>(sel ? `/points/ledger/${sel}` : null); const wallet = useGet<Wallet>(sel ? `/points/wallet?userId=${sel}` : null);
  const inv = ['/points/ledger/' + sel, '/points/wallet?userId=' + sel, '/redemptions?status=REQUESTED', '/rewards', '/points/leaderboard'];
  const award = useAct((v: Record<string, string>) => api('/points', { method: 'POST', body: { internId: v.internId, amount: Number(v.amount) * (v.direction === 'deduct' ? -1 : 1), reason: v.reason, categoryId: v.categoryId || undefined, description: v.description || undefined } }), inv, 'Points recorded');
  const addReward = useAct((v: Record<string, string>) => api('/rewards', { method: 'POST', body: { kind: v.kind, name: v.name, description: v.description || undefined, pointCost: v.kind === 'REDEEMABLE' ? Number(v.points) : undefined, threshold: v.kind === 'ACHIEVEMENT' ? Number(v.points) : undefined } }), inv, 'Reward saved');
  const decide = useAct((v: { id: string; status: string }) => api(`/redemptions/${v.id}/decide`, { method: 'POST', body: { status: v.status } }), inv, 'Updated');
  const reverse = useAct((id: string) => api(`/points/${id}/reverse`, { method: 'POST', body: { reason: 'Correction' } }), inv, 'Reversed with a new ledger entry');
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2"><Button onClick={() => setModal('award')}>Award or deduct points</Button><Button variant="secondary" onClick={() => setModal('reward')}>New reward / milestone</Button></div>
      {!!reds.data?.length && <Card className="p-5"><h2 className="font-display text-lg font-semibold">Redemption requests</h2><ul className="mt-2 text-sm">{reds.data.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 py-1">{r.user?.name} wants <strong>{r.reward.name}</strong> ({r.pointsSpent} pts)<Button size="sm" onClick={() => decide.mutate({ id: r.id, status: 'FULFILLED' })}>Fulfil</Button><Button size="sm" variant="secondary" onClick={() => decide.mutate({ id: r.id, status: 'CANCELLED' })}>Cancel & refund</Button></li>)}</ul></Card>}
      <Card className="p-5"><h2 className="font-display text-lg font-semibold">Ledger</h2>
        <label className="mt-2 block text-sm font-semibold" htmlFor="who">Team member</label><select id="who" value={sel} onChange={(e) => setSel(e.target.value)} className="mt-1 h-10 rounded-[10px] border border-plum/50 bg-surface px-3 text-sm"><option value="">Choose…</option>{interns.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        {sel && wallet.data && <p className="mt-3 text-sm">Balance <strong className="text-lg">{wallet.data.balance}</strong> · lifetime awarded {wallet.data.lifetime}</p>}
        {sel && ledger.data && (!ledger.data.length ? <EmptyState title="No transactions" body="Nothing recorded for this person yet." /> : (
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Ledger</caption><thead><tr className="border-b border-line text-left text-muted"><th className="py-2">Date</th><th>Reason</th><th>Type</th><th className="text-right">Points</th><th /></tr></thead>
            <tbody>{ledger.data.map((t) => <tr key={t.id} className="border-b border-line/60"><td className="py-2">{fmtDate(t.createdAt)}</td><td>{t.reason}</td><td><Status s={t.type} /></td><td className={`text-right font-bold ${t.amount < 0 ? 'text-danger' : 'text-ok'}`}>{t.amount > 0 ? '+' : ''}{t.amount}</td><td className="text-right">{['AWARD', 'DEDUCTION'].includes(t.type) && <Button size="sm" variant="ghost" onClick={() => reverse.mutate(t.id)}>Reverse</Button>}</td></tr>)}</tbody></table></div>))}</Card>
      <Card className="p-5"><h2 className="font-display text-lg font-semibold">Rewards & milestones</h2><ul className="mt-2 text-sm">{rewards.data?.map((r) => <li key={r.id} className="py-1">{r.name} — {r.kind === 'REDEEMABLE' ? `${r.pointCost} pts to redeem` : `unlocks at ${r.threshold} lifetime pts`}</li>)}</ul></Card>
      <FormModal open={modal === 'award'} onClose={() => setModal(null)} title="Award or deduct points" description="Every change needs a reason and is kept permanently in the ledger." busy={award.isPending} onSubmit={async (v) => { await award.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'internId', label: 'Team member', type: 'select', required: true, options: interns.map((p) => ({ value: p.id, label: p.name })) }, { name: 'direction', label: 'Action', type: 'select', defaultValue: 'award', options: [{ value: 'award', label: 'Award' }, { value: 'deduct', label: 'Deduct' }] },
          { name: 'amount', label: 'Points', type: 'number', required: true }, { name: 'reason', label: 'Reason', required: true }, { name: 'categoryId', label: 'Category', type: 'select', options: cats.data?.map((c) => ({ value: c.id, label: c.name })) }, { name: 'description', label: 'Explanation', type: 'textarea' }]} />
      <FormModal open={modal === 'reward'} onClose={() => setModal(null)} title="New reward or milestone" busy={addReward.isPending} onSubmit={async (v) => { await addReward.mutateAsync(v); setModal(null); }}
        fields={[{ name: 'kind', label: 'Type', type: 'select', required: true, defaultValue: 'REDEEMABLE', options: [{ value: 'REDEEMABLE', label: 'Redeemable with points' }, { value: 'ACHIEVEMENT', label: 'Milestone badge (no cost)' }] }, { name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'points', label: 'Points (cost, or lifetime threshold)', type: 'number', required: true }]} />
    </div>
  );
}

export default function Points() {
  const { user } = useAuth();
  return <div><PageHeader title="Points & rewards" sub={user!.role === 'ADMIN' ? 'You alone award and deduct points.' : 'A cosy record of your contributions.'} />{user!.role === 'ADMIN' ? <AdminPoints /> : <InternWallet />}</div>;
}
