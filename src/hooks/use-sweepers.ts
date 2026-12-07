/** Street Sweepers data hooks (TanStack Query) over `sweeperService`. Reads run only for streetSweeper staff. */
import { useMutation, useQueries, useQuery, useQueryClient } from '@packages/tanstack/query';

import { useAuth } from '@/hooks/use-auth';
import { sweeperService, type DistrictInput, type NewAssignmentInput, type RouteInput, type SweeperRoute } from '@/services';
import { hasRole } from '@/utils/roles';

export const sweeperKeys = {
  all: ['sweepers'] as const,
  districts: () => [...sweeperKeys.all, 'districts'] as const,
  routes: (districtId: string) => [...sweeperKeys.all, 'routes', districtId] as const,
  cleaners: () => [...sweeperKeys.all, 'cleaners'] as const,
  activeAssignments: () => [...sweeperKeys.all, 'assignments', 'active'] as const,
};

/** Route statuses change with check-ins from the field: the map polls (plan D12). */
export const ROUTES_REFETCH_MS = 60_000;

function useIsSweeperStaff(): boolean {
  const { session } = useAuth();
  return hasRole(session?.roles, 'streetSweeper');
}

export function useDistrictsQuery() {
  const enabled = useIsSweeperStaff();
  return useQuery({ queryKey: sweeperKeys.districts(), queryFn: () => sweeperService.listDistricts(), enabled });
}

/** The district's routes (with `lastCheckIn`), refetched every 60 s while mounted. */
export function useRoutesQuery(districtId: string | null) {
  const staff = useIsSweeperStaff();
  return useQuery({
    queryKey: sweeperKeys.routes(districtId ?? ''),
    queryFn: () => sweeperService.listRoutes(districtId ?? ''),
    enabled: staff && !!districtId,
    refetchInterval: ROUTES_REFETCH_MS,
  });
}

/** Routes of several districts (Cleaners screen summaries); shares the per-district cache. */
export function useRoutesOfDistricts(districtIds: readonly string[]): { routes: SweeperRoute[]; isPending: boolean; isError: boolean } {
  const staff = useIsSweeperStaff();
  return useQueries({
    queries: districtIds.map((id) => ({
      queryKey: sweeperKeys.routes(id),
      queryFn: () => sweeperService.listRoutes(id),
      enabled: staff,
    })),
    combine: (results) => ({
      routes: results.flatMap((r) => r.data ?? []),
      isPending: results.some((r) => r.isPending),
      isError: results.some((r) => r.isError),
    }),
  });
}

export function useCleanersQuery() {
  const enabled = useIsSweeperStaff();
  return useQuery({ queryKey: sweeperKeys.cleaners(), queryFn: () => sweeperService.listCleaners(), enabled });
}

export function useActiveAssignmentsQuery() {
  const enabled = useIsSweeperStaff();
  return useQuery({ queryKey: sweeperKeys.activeAssignments(), queryFn: () => sweeperService.listActiveAssignments(), enabled });
}

/** Every mutation refreshes all sweeper data (nothing is applied optimistically). */
function useInvalidateSweepers() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: sweeperKeys.all });
}

export function useCreateCleaner() {
  const invalidate = useInvalidateSweepers();
  return useMutation({ mutationFn: (input: { fullName: string }) => sweeperService.createCleaner(input), onSuccess: invalidate });
}

export function useUpdateCleaner() {
  const invalidate = useInvalidateSweepers();
  return useMutation({
    mutationFn: ({ id, fullName }: { id: string; fullName: string }) => sweeperService.updateCleaner(id, { fullName }),
    onSuccess: invalidate,
  });
}

export function useSetCleanerActive() {
  const invalidate = useInvalidateSweepers();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => sweeperService.setCleanerActive(id, active),
    onSuccess: invalidate,
  });
}

export function useSaveDistrict() {
  const invalidate = useInvalidateSweepers();
  return useMutation({ mutationFn: (input: DistrictInput) => sweeperService.saveDistrict(input), onSuccess: invalidate });
}

export function useSaveRoute() {
  const invalidate = useInvalidateSweepers();
  return useMutation({ mutationFn: (input: RouteInput) => sweeperService.saveRoute(input), onSuccess: invalidate });
}

export function useCreateAssignment() {
  const invalidate = useInvalidateSweepers();
  return useMutation({ mutationFn: (input: NewAssignmentInput) => sweeperService.createAssignment(input), onSuccess: invalidate });
}

export function useEndAssignment() {
  const invalidate = useInvalidateSweepers();
  return useMutation({ mutationFn: (id: string) => sweeperService.endAssignment(id), onSuccess: invalidate });
}
