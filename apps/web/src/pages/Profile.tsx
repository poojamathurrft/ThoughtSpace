import { useAuth } from '@/auth/auth';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/kit';
import { Link } from 'react-router-dom';

export default function Profile() {
  const { user } = useAuth();
  return (<div><PageHeader title="Profile" /><Card className="max-w-md p-5 text-sm"><p><strong>Name:</strong> {user!.name}</p><p><strong>Email:</strong> {user!.email}</p><p><strong>Role:</strong> {user!.role.toLowerCase()}</p>
    <p className="mt-3 text-muted">Need a new password? <Link className="underline" to="/forgot-password">Request a reset link</Link>.</p></Card></div>);
}
