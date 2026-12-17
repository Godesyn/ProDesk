import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RouterOutputs } from '@server/trpc/router';
import { useTRPC } from '@shared/lib/trpc';
import { formatPrice } from '@shared/lib/utils';
import { SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from './parts/states';

/** The brand whose codes are on screen, and what this person may do with them. */
export interface Addey {
  brand: { id: string; name: string };
  overview: RouterOutputs['addey']['overview'];
  timeZone: string;
  /** Viewers look; everyone else may change things. */
  canEdit: boolean;
  /** The owner and admins. Everyone else never sees an amount they can't act on. */
  seesMoney: boolean;
  /** What one live code of each kind costs a month. Null = not known. */
  price: { link: string | null; campaign: string | null };
  /** A beta brand pays nothing. */
  free: boolean;
  entitlement: RouterOutputs['shortLinks']['entitlement'];
}

const Ctx = createContext<Addey | null>(null);

export function useAddey(): Addey {
  const addey = useContext(Ctx);
  if (!addey) throw new Error('useAddey is only for screens inside <AddeyProvider>');
  return addey;
}

export function AddeyProvider({ brand, children }: { brand: Addey['brand']; children: React.ReactNode }) {
  const trpc = useTRPC();
  const overview = useQuery({
    ...trpc.addey.overview.queryOptions({ brandId: brand.id }),
    // Scans happen out in the world: nothing here tells us to look again.
    refetchInterval: 60_000,
  });
  const entitlement = useQuery(trpc.shortLinks.entitlement.queryOptions({ brandId: brand.id }));

  if (!overview.data || !entitlement.data) {
    return overview.isError || entitlement.isError ? (
      <SmallError
        what="Addey"
        onRetry={() => {
          void overview.refetch();
          void entitlement.refetch();
        }}
      />
    ) : (
      <SmallLoading />
    );
  }

  const { newLinkAmount, newCampaignAmount, currency, betaExempt } = entitlement.data;
  const price = (amount: number | null) => (amount === null ? null : formatPrice(amount, currency));
  return (
    <Ctx.Provider
      value={{
        brand,
        overview: overview.data,
        timeZone: overview.data.timeZone,
        canEdit: overview.data.role !== 'Viewer',
        seesMoney: overview.data.monthly !== null,
        price: { link: price(newLinkAmount), campaign: price(newCampaignAmount) },
        free: betaExempt,
        entitlement: entitlement.data,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
