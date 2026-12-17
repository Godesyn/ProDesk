import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import type { RouterOutputs } from '@server/trpc/router';
import type { DeskApp } from '@server/modules/desk/apps';

export type DeskHome = RouterOutputs['desk']['home'];
export type DeskRecord = RouterOutputs['desk']['records']['items'][number];

export function useDeskHome(brandId: string) {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.desk.home.queryOptions({ brandId }),
    // Clicks arrive from outside, so nothing in the app tells us to look again.
    refetchInterval: 60_000,
  });
}

/** Adding an app is free: it moves from "Discover apps" to "Your apps". */
export function useAddApp(brandId: string) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation({
    ...trpc.desk.addApp.mutationOptions(),
    onSuccess: ({ added }, { app }) => {
      if (added) toast.success(`${PRODESK_APPS[app].name} added to your apps`);
      return qc.invalidateQueries({ queryKey: trpc.desk.home.queryKey({ brandId }) });
    },
    onError: (e) => toastError(e),
  });
}

export function useDeskRecords(brandId: string, attentionOnly: boolean) {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.desk.records.queryOptions({ brandId, attentionOnly, limit: 50 }),
    placeholderData: keepPreviousData,
  });
}

export function useMarkRecordsRead(brandId: string) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation({
    ...trpc.desk.markRecordsRead.mutationOptions(),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: trpc.desk.home.queryKey({ brandId }) }),
        qc.invalidateQueries({ queryKey: trpc.desk.records.queryKey() }),
      ]),
    onError: (e) => toastError(e),
  });
}

/** May this person open the app, and have they (or someone) added it? */
export function appState(home: DeskHome | undefined, app: DeskApp): 'added' | 'available' | 'no-access' {
  const mine = home?.apps.find((a) => a.app === app);
  if (!mine) return 'available';
  return mine.role ? 'added' : 'no-access';
}
