import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@shared/lib/trpc';
import { formatPrice } from '@shared/lib/utils';
import { AppFrame, FrameCard, FrameCardTotal } from '@shared/components/prodesk/app-frame';
import { CheckoutReturn } from '@shared/components/prodesk/billing';
import { useAddey } from './addey';
import { dayMonth, plural } from './format';
import { useLinksContext } from './use-context';
import { useLinksInvalidate } from './use-invalidate';

const MORE = ['/settings', '/billing', '/support', '/drafts'];

export function Shell({ children }: { children: ReactNode }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { brand, canEdit, seesMoney } = useAddey();
  const { brands } = useLinksContext();
  const { afterBillingChange, afterCampaignChange } = useLinksInvalidate();
  return (
    <AppFrame
      app="addey"
      brand={brand}
      brands={brands}
      foot={<CostCard />}
      groups={[
        {
          label: 'Create',
          items: [
            { path: '/', label: 'Links', also: ['/new', '/links'] },
            { path: '/campaigns', label: 'Campaigns' },
            ...(canEdit
              ? [
                  { path: '/bulk', label: 'Bulk links' },
                  { path: '/drafts', label: 'Drafts' },
                ]
              : []),
          ],
        },
        { label: 'Measure', items: [{ path: '/analytics', label: 'Analytics' }] },
        {
          label: 'Account',
          items: [
            { path: '/settings', label: 'Settings' },
            ...(seesMoney ? [{ path: '/billing', label: 'Billing' }] : []),
            { path: '/support', label: 'Support' },
          ],
        },
      ]}
      pills={[
        { path: '/', label: 'Links', also: ['/new', '/links'] },
        { path: '/campaigns', label: 'Campaigns' },
        { path: '/analytics', label: 'Analytics' },
        ...(canEdit ? [{ path: '/bulk', label: 'Bulk' }] : []),
        { path: '/more', label: 'More', also: MORE },
      ]}
    >
      {children}
      <CheckoutReturn
        look={async () => (await qc.fetchQuery({ ...trpc.shortLinks.entitlement.queryOptions({ brandId: brand.id }), staleTime: 0 })).entitled}
        onPaid={() => {
          afterBillingChange();
          afterCampaignChange();
        }}
        words={(at) =>
          at === '/billing'
            ? {
                paid: 'Payment done. You can switch codes on now.',
                cancelled: 'No payment was taken.',
                slow: 'Your payment is still going through.',
              }
            : {
                paid: 'Payment done. Your code is live.',
                cancelled: 'No payment was taken. Your code is still a draft.',
                slow: 'Your payment is still going through. Your code goes live as soon as it does.',
              }
        }
      />
    </AppFrame>
  );
}

/** What's live and what it costs, always in sight. */
function CostCard() {
  const { overview, entitlement, free } = useAddey();
  const { live, liveCampaigns, drafts } = overview.counts;
  const money = (n: number) => formatPrice(n, entitlement.currency);
  const line = (n: number, what: string, each: number | null) => (
    <p className="flex justify-between gap-2">
      <span>{plural(n, `live ${what}`)}</span>
      {overview.monthly && !free && each !== null && <span>{money(n * each)}</span>}
    </p>
  );
  return (
    <FrameCard>
      {live + liveCampaigns === 0 ? (
        <p>{drafts ? `${plural(drafts, 'draft')} · free until live` : 'Free until a code goes live'}</p>
      ) : (
        <>
          {live > 0 && line(live, 'code', entitlement.newLinkAmount)}
          {liveCampaigns > 0 && line(liveCampaigns, 'campaign', entitlement.newCampaignAmount)}
        </>
      )}
      {overview.monthly && live + liveCampaigns > 0 && (
        <FrameCardTotal>
          {free ? (
            'Free during the beta'
          ) : (
            <>
              <span>{overview.nextInvoiceOn ? `Due ${dayMonth(overview.nextInvoiceOn, overview.timeZone)}` : 'Each month'}</span>
              <span>{money(overview.monthly.amount)}</span>
            </>
          )}
        </FrameCardTotal>
      )}
    </FrameCard>
  );
}
