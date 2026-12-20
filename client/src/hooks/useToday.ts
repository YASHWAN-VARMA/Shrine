import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@/api/endpoints';

// The server decides what day it is in the user's timezone. The client asks rather than
// computing a day key from the browser clock, which is what ARCHITECTURE.md §7 requires.
export function useToday(): { dayKey: string | null; isLoading: boolean } {
  const query = useQuery({
    queryKey: ['dashboard', 'today'],
    queryFn: () => dashboardApi.today(),
    staleTime: 60_000,
  });

  return { dayKey: query.data?.today.dayKey ?? null, isLoading: query.isLoading };
}
