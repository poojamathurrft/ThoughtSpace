import { createContext, useContext, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';

export type Role = 'ADMIN' | 'INTERN' | 'EMPLOYEE' | 'FREELANCER' | 'COLLABORATOR';
export interface Me { id: string; email: string; name: string; role: Role }
interface Ctx { user: Me | null; loading: boolean; login: (e: string, p: string) => Promise<void>; logout: () => Promise<void> }
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ['me'], retry: false, staleTime: 60_000,
    queryFn: async () => { try { return (await api<{ user: Me }>('/auth/me')).user; } catch (e) { if (e instanceof ApiError && e.status === 401) return null; throw e; } },
  });
  const login = useMutation({ mutationFn: (v: { e: string; p: string }) => api<{ user: Me }>('/auth/login', { method: 'POST', body: { email: v.e, password: v.p } }), onSuccess: (r) => qc.setQueryData(['me'], r.user) });
  const logout = useMutation({ mutationFn: () => api('/auth/logout', { method: 'POST' }), onSuccess: () => { qc.clear(); qc.setQueryData(['me'], null); } });
  return <AuthCtx.Provider value={{ user: me.data ?? null, loading: me.isLoading, login: async (e, p) => { await login.mutateAsync({ e, p }); }, logout: async () => { await logout.mutateAsync(); } }}>{children}</AuthCtx.Provider>;
}
