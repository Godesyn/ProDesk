import type { ReactNode } from 'react';
import { Building2, ChartNoAxesColumn, CreditCard, LifeBuoy, Megaphone, PenLine, Settings, UserRound, UsersRound } from '@shared/components/icons';
import { useQueryClient } from '@tanstack/react-query';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { useTRPC } from '@shared/lib/trpc';
import { formatPrice } from '@shared/lib/utils';
import { AppFrame, FrameCard, FrameCardTotal } from '@shared/components/prodesk/app-frame';
import { CheckoutReturn } from '@shared/components/prodesk/billing';
import { useSigkitt } from './sigkitt';
import { useSignaturesContext } from './use-context';
import { useSigkittInvalidate } from './use-invalidate';

const SIGNATURES = ['/new', '/signatures', '/generate'];

export function Shell({ children }: { children: ReactNode }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { brand, overview, manages } = useSigkitt();
  const { brands } = useSignaturesContext();
  const { afterBillingChange } = useSigkittInvalidate();
  const support = { path: '/support', label: 'Support', icon: LifeBuoy };
  return (
    <AppFrame
      app="sigkitt"
      brand={brand}
      brands={brands}
      foot={manages && <SeatsCard />}
      groups={[
        {
          label: 'Create',
          items: [
            { path: '/', label: manages ? 'Signatures' : 'My signature', icon: PenLine, also: SIGNATURES },
            ...(manages ? [{ path: '/campaigns', label: 'Campaigns', icon: Megaphone }] : []),
          ],
        },
        {
          label: 'Organise',
          items: manages
            ? [
                { path: '/departments', label: 'Departments', icon: Building2 },
                { path: '/team', label: 'Team', icon: UsersRound },
              ]
            : [],
        },
        { label: 'Measure', items: manages ? [{ path: '/analytics', label: 'Analytics', icon: ChartNoAxesColumn }] : [] },
        {
          label: 'Account',
          items: manages
            ? [{ path: '/settings', label: 'Settings', icon: Settings }, ...(overview.money ? [{ path: '/billing', label: 'Billing', icon: CreditCard }] : []), support]
            : [support, { path: '/more', label: 'Your account', icon: UserRound }],
        },
      ]}
      pills={
        manages
          ? [
              { path: '/', label: 'Signatures', also: SIGNATURES },
              { path: '/campaigns', label: 'Campaigns' },
              { path: '/analytics', label: 'Analytics' },
              { path: '/departments', label: 'Departments' },
              { path: '/more', label: 'More', also: ['/team', '/settings', '/billing', '/support'] },
            ]
          : [
              { path: '/', label: 'My signature', also: SIGNATURES },
              { path: '/support', label: 'Support' },
              { path: '/more', label: 'More' },
            ]
      }
    >
      {children}
      {overview.money && (
        <CheckoutReturn
          look={async () => !(await qc.fetchQuery({ ...trpc.sigkitt.overview.queryOptions({ brandId: brand.id }), staleTime: 0 })).money?.needsCard}
          onPaid={() => void afterBillingChange()}
          words={() => ({
            paid: 'Payment done. You can add people now.',
            cancelled: 'No payment was taken.',
            slow: 'Your payment is still going through.',
          })}
        />
      )}
    </AppFrame>
  );
}

/** How many have it, and what that costs, always in sight. */
function SeatsCard() {
  const { overview, free, timeZone } = useSigkitt();
  const { counts, money } = overview;
  if (!counts) return null;
  const { seats, installed, departments, liveCampaigns } = counts;
  return (
    <FrameCard>
      <p>{seats ? `${installed} of ${seats} installed` : 'Free to design'}</p>
      <div aria-hidden className="my-1.5 h-1 rounded-full bg-[var(--nav-edge)]">
        <div className="h-full rounded-full bg-[var(--app)]" style={{ width: `${seats ? (installed / seats) * 100 : 0}%` }} />
      </div>
      <p>{[plural(departments, 'department'), liveCampaigns > 0 && plural(liveCampaigns, 'live campaign')].filter(Boolean).join(' · ')}</p>
      {money && seats > 0 && (
        <FrameCardTotal>
          {free ? (
            'Free during the beta'
          ) : (
            <>
              <span>{money.nextInvoiceOn ? `Due ${dayMonth(money.nextInvoiceOn, timeZone)}` : 'Each month'}</span>
              <span>{formatPrice(money.monthly, money.currency)}</span>
            </>
          )}
        </FrameCardTotal>
      )}
    </FrameCard>
  );
}
