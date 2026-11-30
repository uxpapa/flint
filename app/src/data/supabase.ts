import type { Repository } from './repository';

export function createSupabaseRepository(_url: string, _anonKey: string): Repository {
  throw new Error('Supabase adapter not built yet');
}
