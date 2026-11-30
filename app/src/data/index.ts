import { QueryClient, useQuery } from '@tanstack/react-query';

import { demoRepository } from './demo';
import type { Repository } from './repository';
import { createSupabaseRepository } from './supabase';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Supabase when both keys are configured, otherwise the on-device demo. */
export const repo: Repository = url && key ? createSupabaseRepository(url, key) : demoRepository;
export const isDemo = repo.kind === 'demo';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});

/** Bookings change availability, lists and calendars at once — refresh everything. */
export function refreshAll() {
  return queryClient.invalidateQueries();
}

export function useProfile() {
  return useQuery({ queryKey: ['profile'], queryFn: () => repo.getProfile(), staleTime: Infinity });
}
