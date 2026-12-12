import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/auth/auth';
import AppLayout from '@/layout/AppLayout';
import { navFor } from '@/layout/nav';
import { ForgotPassword, Login, SetPassword } from '@/pages/AuthPages';
import Dashboard from '@/pages/Dashboard';
import ComingSoon from '@/pages/ComingSoon';

const Team = lazy(() => import('@/pages/Team')); const Tasks = lazy(() => import('@/pages/Tasks')); const TaskDetail = lazy(() => import('@/pages/TaskDetail')); const Projects = lazy(() => import('@/pages/Projects'));
const Points = lazy(() => import('@/pages/Points')); const Growth = lazy(() => import('@/pages/Growth')); const Learning = lazy(() => import('@/pages/Learning')); const Feedback = lazy(() => import('@/pages/Feedback'));
const Reimbursements = lazy(() => import('@/pages/Reimbursements')); const Leave = lazy(() => import('@/pages/Leave')); const Calendar = lazy(() => import('@/pages/Calendar')); const Knowledge = lazy(() => import('@/pages/Knowledge'));
const Reports = lazy(() => import('@/pages/Reports')); const Notifications = lazy(() => import('@/pages/Notifications')); const Settings = lazy(() => import('@/pages/Settings')); const Profile = lazy(() => import('@/pages/Profile'));
const IdeaBoard = lazy(() => import('@/pages/Ideas').then((m) => ({ default: m.IdeaBoard }))); const IdeaDetail = lazy(() => import('@/pages/Ideas').then((m) => ({ default: m.IdeaDetail })));

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid h-full place-items-center text-sm text-muted" role="status">Loading…</div>;
  return user ? <AppLayout /> : <Navigate to="/login" replace />;
}
function RoleRoute({ path, children }: { path: string; children: React.ReactNode }) {
  const { user } = useAuth();
  return navFor(user!.role).some((n) => n.to === path) ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted" role="status">Loading…</div>}>
      <Routes>
        <Route path="/login" element={<Login />} /><Route path="/forgot-password" element={<ForgotPassword />} /><Route path="/accept-invite" element={<SetPassword mode="invite" />} /><Route path="/reset-password" element={<SetPassword mode="reset" />} />
        <Route element={<Protected />}>
          <Route index element={<Dashboard />} />
          <Route path="tasks" element={<Tasks />} /><Route path="tasks/:id" element={<TaskDetail />} /><Route path="projects" element={<Projects />} />
          <Route path="team" element={<RoleRoute path="/team"><Team /></RoleRoute>} />
          <Route path="ideas" element={<IdeaBoard />} /><Route path="ideas/:id" element={<IdeaDetail />} />
          <Route path="points" element={<Points />} /><Route path="growth" element={<Growth />} /><Route path="learning" element={<RoleRoute path="/learning"><Learning /></RoleRoute>} />
          <Route path="feedback" element={<Feedback />} /><Route path="reimbursements" element={<Reimbursements />} /><Route path="leave" element={<Leave />} /><Route path="calendar" element={<Calendar />} /><Route path="knowledge" element={<Knowledge />} />
          <Route path="reports" element={<RoleRoute path="/reports"><Reports /></RoleRoute>} /><Route path="notifications" element={<Notifications />} /><Route path="settings" element={<RoleRoute path="/settings"><Settings /></RoleRoute>} /><Route path="profile" element={<Profile />} />
          <Route path="*" element={<ComingSoon />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
