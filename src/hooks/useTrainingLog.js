import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';

/**
 * useTrainingLog — personal training log (sessions + profile).
 * Each pilot only gets their own data; the admin can pass `driverCode`
 * to read another pilot's log (read-only, enforced server-side + RLS).
 */
export function useTrainingLog(driverCode) {
  return useQuery({
    queryKey: ['training', 'log', driverCode || 'me'],
    queryFn: () => api.training.logList(driverCode || undefined),
    staleTime: 30_000,
  });
}

function useInvalidatingMutation(fn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training', 'log'] }),
  });
}

export const useSaveTrainingSession = () => useInvalidatingMutation((session) => api.training.logSave(session));
export const useDeleteTrainingSession = () => useInvalidatingMutation((id) => api.training.logDelete(id));
export const useSaveTrainingProfile = () => useInvalidatingMutation((profile) => api.training.profileSave(profile));
