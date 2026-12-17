import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, FilePen, LifeBuoy, SlidersHorizontal, UsersRound } from '@shared/components/icons';
import { MoreItem, PageHead } from '@shared/components/prodesk/page';
import { isOpenTicket } from '@shared/components/prodesk/support';
import { Btn, CARD, EYEBROW } from '@shared/components/prodesk/ui';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { useSupportTickets } from '@shared/pages/support/use-support';
import { useAddey } from '../addey';
import { SHORT_PREFIX } from '../format';
import { RemoveAddey } from '../parts/remove-addey';

/** The phone's way to everything that isn't in the row of buttons at the top. */
export function MorePage() {
  const trpc = useTRPC();
  const { brand, overview, entitlement, canEdit, seesMoney, free } = useAddey();
  const managesTeam = overview.role === 'Admin';
  const { data: settings } = useQuery(trpc.addey.settings.queryOptions({ brandId: brand.id }));
  const { data: team } = useQuery({ ...trpc.desk.team.queryOptions({ brandId: brand.id }), enabled: managesTeam });
  const open = useSupportTickets().data?.items.filter(isOpenTicket).length;
  const [removing, setRemoving] = useState(false);
  const { drafts } = overview.counts;

  return (
    <>
      <PageHead title="More" />
      <ul className={cn(CARD, 'divide-y divide-[#f0f2f2] overflow-hidden')}>
        <MoreItem href="/settings" icon={SlidersHorizontal} name="Settings and defaults" />
        {managesTeam && <MoreItem href="/settings/team" icon={UsersRound} name="Team access" value={team?.filter((p) => p.addey).length} />}
        {seesMoney && (
          <MoreItem
            href="/billing"
            icon={CreditCard}
            name="Billing"
            value={free ? 'Free' : overview.monthly && `${formatPrice(overview.monthly.amount, entitlement.currency)} a month`}
          />
        )}
        <MoreItem href="/support" icon={LifeBuoy} name="Support" value={open ? `${open} open` : undefined} />
        {canEdit && <MoreItem href="/drafts" icon={FilePen} name="Saved drafts" value={drafts || undefined} />}
      </ul>

      <h2 className={cn(EYEBROW, 'mb-1.5 mt-6 px-1')}>Defaults for new links</h2>
      <ul className={cn(CARD, 'divide-y divide-[#f0f2f2] overflow-hidden')}>
        <MoreItem href="/settings" name="QR style" value={settings && DOTS[settings.qrConfig.dotStyle ?? 'square']} />
        <MoreItem href="/settings/domain" name="Short-link domain" value={SHORT_PREFIX} />
        <MoreItem href="/settings" name="Your name on the paused page" value={settings && (settings.brandedPausedPage ? 'On' : 'Off')} />
      </ul>

      {overview.isOwner && (
        <Btn look="danger" className="mt-6 h-11 w-full" onClick={() => setRemoving(true)}>
          Remove Addey from this brand
        </Btn>
      )}
      {removing && <RemoveAddey onClose={() => setRemoving(false)} />}
    </>
  );
}

const DOTS = { square: 'Squares', dots: 'Dots', rounded: 'Rounded', classy: 'Classic' };
