'use client';

import type { Campus } from '@cuny-connect/shared/campuses';
import { useCampuses } from '@cuny-connect/shared/use-campuses';

import { supabase } from '@/lib/supabase/browser';

/** The Campus with this id, once Campuses have loaded; undefined while loading or when there is no such Campus. */
export function useCampus(id: string | null | undefined): Campus | undefined {
  const { state } = useCampuses(supabase);
  return state.status === 'loaded' && id ? state.campuses.find((campus) => campus.id === id) : undefined;
}
