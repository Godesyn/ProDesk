import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from '@shared/components/icons';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { CardBox, InvoiceList, PlanBox, PricingTicks, useAppPlan } from '@shared/components/prodesk/billing';
import { PageHead } from '@shared/components/prodesk/page';
import { Btn, EYEBROW } from '@shared/components/prodesk/ui';
import { PRODESK_ORIGINS } from '@shared/lib/origins';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { useAddey } from '../addey';
import { dayMonth, plural } from '../format';
import { useLinksInvalidate } from '../use-invalidate';

/** Addey's part of the bill. Only the owner and admins get here. */
export function BillingPage() {
  const trpc = useTRPC();
  const { brand, price, free, overview, entitlement, timeZone } = useAddey();
  const { live, liveCampaigns } = overview.counts;
  const { afterBillingChange } = useLinksInvalidate();
  const openCrossApp = useCrossAppOpen();
  const plan = useAppPlan(brand.id, 'url_shortener');
  const { sub } = plan;
  const invoices = useQuery(trpc.shortLinks.invoices.queryOptions({ brandId: brand.id }));

  return (
    <>
      <PageHead title="Billing" sub={`What Addey costs ${brand.name}. One invoice for all ProDesk apps.`}>
        <Btn look="outline" onClick={() => void openCrossApp(PRODESK_ORIGINS.dashboard, '/settings/billing')}>
          Open ProDesk billing <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Btn>
      </PageHead>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Cost endsOn={sub?.active && sub.cancelAtPeriodEnd ? sub.currentPeriodEnd : null} />
        <PricingTicks
          title="How Addey pricing works"
          lines={[
            'Building, drafts and codes that are off are free',
            price.link && `${price.link} a month for each live code`,
            price.campaign && `${price.campaign} a month for each live campaign`,
            'You only pay for the days a code is on. Switch off any time',
          ]}
        />
      </div>

      {!free && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CardBox brandId={brand.id} without="You only need one when your first code goes live." />
          <PlanBox
            app="addey"
            brandId={brand.id}
            plan={plan}
            isOwner={overview.isOwner}
            timeZone={timeZone}
            // A first subscription starts by itself when a code is switched on; this is for doing it ahead.
            priceId={live === 0 && liveCampaigns > 0 ? entitlement.campaignPriceId : entitlement.priceId}
            onChanged={afterBillingChange}
            words={{
              running: 'It grows and shrinks with your live codes. With nothing live, you pay nothing.',
              ending: 'Your live codes are paid for until then. Carry on to keep them after that.',
              ended: 'Start again to switch codes on.',
              unstarted: 'It starts by itself when you switch your first code on.',
              stopping: (until) => `Live codes keep working until ${until}. Your links and drafts stay here.`,
              started: 'You can switch codes on now',
            }}
          />
        </div>
      )}
      <InvoiceList
        className="mt-4"
        invoices={invoices.data}
        failed={invoices.isError}
        onRetry={() => void invoices.refetch()}
        timeZone={timeZone}
        empty={
          live + liveCampaigns
            ? 'Your invoices show up here as soon as the first one is sent.'
            : 'You’re building for free. Your first invoice arrives the month a code goes live.'
        }
      />
    </>
  );
}

function Cost({ endsOn }: { endsOn: string | null }) {
  const { overview, entitlement, free, timeZone } = useAddey();
  const { live, liveCampaigns } = overview.counts;
  const total = overview.monthly?.amount ?? 0;
  const money = (n: number) => formatPrice(n, entitlement.currency);
  const lines = [
    { n: live, what: 'live code', each: entitlement.newLinkAmount },
    { n: liveCampaigns, what: 'live campaign', each: entitlement.newCampaignAmount },
  ].filter((l) => l.n > 0);
  // Codes keep the price they went live at, so today's rates only add up when none is older.
  const plain = lines.every((l) => l.each !== null) && lines.reduce((sum, l) => sum + l.n * l.each!, 0) === total;

  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[12px] bg-[#121414] p-5 text-white">
      <div>
        <p className={cn(EYEBROW, 'text-[#b3b8b9]')}>Each month</p>
        <p className="mt-1.5 text-[34px] font-semibold leading-10 tracking-[-0.02em]">{free ? 'Free' : money(total)}</p>
        <p className="mt-1 text-[12.5px] leading-[18px] text-[#b3b8b9]">
          {free
            ? 'Everything in Addey is free during the beta.'
            : endsOn
              ? `Ends ${dayMonth(endsOn, timeZone)}`
              : overview.nextInvoiceOn
                ? `Next invoice ${dayMonth(overview.nextInvoiceOn, timeZone)}`
                : 'With everything that’s live today'}
        </p>
        {!free && entitlement.monthlyTotal > total && (
          <p className="mt-1 text-[12.5px] leading-[18px] text-[#b3b8b9]">
            All your brands together: {money(entitlement.monthlyTotal)} a month, on one invoice.
          </p>
        )}
      </div>
      <dl className="min-w-[190px] space-y-1.5 text-[13px]">
        {lines.length === 0 && <dt className="text-[#b3b8b9]">Nothing is live</dt>}
        {lines.map((l) => (
          <div key={l.what} className="flex justify-between gap-6">
            <dt>
              {plural(l.n, l.what)}
              {plain && !free && ` × ${money(l.each!)}`}
            </dt>
            {plain && !free && <dd className="font-medium">{money(l.n * l.each!)}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
