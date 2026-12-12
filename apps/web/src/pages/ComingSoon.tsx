import { useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
export default function ComingSoon() {
  const { pathname } = useLocation();
  return <Card><EmptyState title="Not built yet" body={`The ${pathname.slice(1)} module is scheduled in a later phase. See IMPLEMENTATION_STATUS.md.`} /></Card>;
}
