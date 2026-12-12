import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/auth/auth';
import AppLayout from '@/layout/AppLayout';
import { navFor } from '@/layout/nav';
import { ForgotPassword, Login, SetPassword } from '@/pages/AuthPages';
import Dashboard from '@/pages/Dashboard';
import Team from '@/pages/Team';
import ComingSoon from '@/pages/ComingSoon';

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
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/accept-invite" element={<SetPassword mode="invite" />} />
      <Route path="/reset-password" element={<SetPassword mode="reset" />} />
      <Route element={<Protected />}>
        <Route index element={<Dashboard />} />
        <Route path="team" element={<RoleRoute path="/team"><Team /></RoleRoute>} />
        <Route path="*" element={<ComingSoon />} />
      </Route>
    </Routes>
  );
}
