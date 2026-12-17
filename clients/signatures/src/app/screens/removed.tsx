/** Instead of the app, after the owner took SigKitt off the brand. */
import { useMutation } from '@tanstack/react-query';
import { PackageOpen } from '@shared/components/icons';
import { toast } from 'sonner';
import type { RouterOutputs } from '@server/trpc/router';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { PRODESK_ORIGINS } from '@shared/lib/origins';
import { useTRPC } from '@shared/lib/trpc';
import { formatPrice } from '@shared/lib/utils';
import { Empty } from '@shared/components/prodesk/states';
import { Btn } from '@shared/components/prodesk/ui';
import { useSigkittInvalidate } from '../use-invalidate';

export function RemovedPage({ brand, overview }: { brand: { id: string; name: string }; overview: RouterOutputs['sigkitt']['overview'] }) {
  const trpc = useTRPC();
  const openCrossApp = useCrossAppOpen();
  const { afterBillingChange } = useSigkittInvalidate();
  const { isOwner, removedAt, timeZone, ownerFirstName, money } = overview;
  const restore = useMutation(
    trpc.sigkitt.restore.mutationOptions({
      onSuccess: async ({ waiting }) => {
        await afterBillingChange();
        toast.success(waiting ? `SigKitt is back. ${plural(waiting, 'person waits', 'people wait')} for a card in Billing.` : 'SigKitt is back, with everyone in it');
      },
      onError: (e) => toastError(e),
    }),
  );
  return (
    <main className="mx-auto max-w-[1180px] px-4 pt-16">
      <Empty
        icon={<PackageOpen />}
        title={`SigKitt was removed from ${brand.name}`}
        note={isOwner && money?.each ? `Everyone who had a seat gets it back, at ${formatPrice(money.each, money.currency)} a month each.` : undefined}
        actions={
          <>
            <Btn look="outline" onClick={() => void openCrossApp(PRODESK_ORIGINS.dashboard, '/')}>
              Open ProDesk
            </Btn>
            {isOwner && (
              <Btn look="app" disabled={restore.isPending} onClick={() => restore.mutate({ brandId: brand.id })}>
                {restore.isPending ? 'Adding it back…' : 'Add it back'}
              </Btn>
            )}
          </>
        }
      >
        {removedAt && `Since ${dayMonth(removedAt, timeZone)}. `}Signatures already in people’s emails still work, without campaign banners. Designs, people and numbers are kept.
        {!isOwner && ` ${ownerFirstName ?? 'The owner'} can add it back.`}
      </Empty>
    </main>
  );
}
