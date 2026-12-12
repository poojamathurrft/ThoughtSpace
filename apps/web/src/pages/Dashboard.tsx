import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { api } from '@/lib/api';
import { useAuth } from '@/auth/auth';
import { Card, Skeleton } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/motion';
import { EmptyState } from '@/components/ui/empty-state';

export default function Dashboard() {
  const { user } = useAuth(); const admin = user!.role === 'ADMIN';
  const team = useQuery({ queryKey: ['users'], enabled: admin, queryFn: () => api<{ isActive: boolean }[]>('/users') });
  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-2xl">Hello, {user!.name}</h1><p className="text-sm text-muted">{admin ? 'Team overview' : 'Your workspace'}</p></div>
      {admin && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="p-5"><div className="text-sm text-muted">Active team members</div>
              <div className="mt-2 text-3xl font-semibold">{team.isLoading ? <Skeleton className="h-9 w-12" /> : <AnimatedNumber value={team.data?.length ?? 0} />}</div></Card>
          </motion.div>
        </div>
      )}
      <Card><EmptyState title="Task and progress widgets arrive with Projects & Tasks" body="This dashboard will show deadlines, time logged, points and growth once those modules are live. Nothing here is placeholder data." /></Card>
    </div>
  );
}
