import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api, ApiError } from './api';
import { useToast } from '@/components/toast';

export const useGet = <T,>(path: string | null, key?: QueryKey) =>
  useQuery({ queryKey: key ?? [path], queryFn: () => api<T>(path!), enabled: !!path });

/** Mutation that invalidates the given query-key prefixes and surfaces API errors as toasts. */
export function useAct<V = void, R = unknown>(fn: (v: V) => Promise<R>, invalidate: string[] = [], okMsg?: string) {
  const qc = useQueryClient(); const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { invalidate.forEach((k) => void qc.invalidateQueries({ queryKey: [k] })); if (okMsg) toast(okMsg); },
    onError: (e) => toast(e instanceof ApiError ? e.message : 'Something went wrong', 'error'),
  });
}
