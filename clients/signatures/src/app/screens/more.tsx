/** The phone's way to everything that isn't in the row of buttons at the top. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, LifeBuoy, SlidersHorizontal, Signature, UsersRound } from '@shared/components/icons';
import { useCurrentUser } from '@shared/auth/auth-context';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { MoreItem, PageHead, Section } from '@shared/components/prodesk/page';
import { isOpenTicket } from '@shared/components/prodesk/support';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import { useSupportTickets } from '@shared/pages/support/use-support';
import { RemoveSigkitt } from '../parts/remove-sigkitt';
import { useSigkitt } from '../sigkitt';
import { SignOut } from './settings';

export function MorePage() {
  const trpc = useTRPC();
  const { brand, overview, manages, free } = useSigkitt();
  const { data: user } = useCurrentUser();
  const { data: versions } = useQuery({ ...trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id, everyone: true }), enabled: manages });
  const open = useSupportTickets().data?.items.filter(isOpenTicket).length;
  const [removing, setRemoving] = useState(false);
  const { counts, money, isOwner } = overview;
  return (
    <>
      <PageHead title={manages ? 'More' : 'Your account'} />
      <ul className={cn(CARD, 'mb-5 divide-y divide-[#f0f2f2] overflow-hidden')}>
        {manages && (
          <>
            <MoreItem href="/team" icon={UsersRound} name="Team" value={counts && `${counts.installed} of ${counts.seats} installed`} />
            <MoreItem href="/settings" icon={SlidersHorizontal} name="Settings and defaults" />
            <MoreItem href="/settings/saved" icon={Signature} name="Saved signatures" value={versions?.length} />
          </>
        )}
        {money && <MoreItem href="/billing" icon={CreditCard} name="Billing" value={free ? 'Free' : `${formatPrice(money.monthly, money.currency)} a month`} />}
        <MoreItem href="/support" icon={LifeBuoy} name="Support" value={open ? `${open} open` : undefined} />
      </ul>
      <Section title="Signed in as" sub={user?.email}>
        <SignOut />
      </Section>
      {isOwner && (
        <Btn look="danger" className="mt-5 h-11 w-full" onClick={() => setRemoving(true)}>
          Remove SigKitt from this brand
        </Btn>
      )}
      {removing && <RemoveSigkitt onClose={() => setRemoving(false)} />}
    </>
  );
}
