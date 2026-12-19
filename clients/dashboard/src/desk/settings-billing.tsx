import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber, formatPrice } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { useAppPrices } from '@shared/auth/desk/layout';
import {
  ExploreFeatureSubscriptions,
  FeatureSubscriptionsSection,
} from '@shared/components/feature-subscriptions/feature-subscriptions-section';
import type { DeskApp } from '@server/modules/desk/apps';
import type { Brand } from '../suite/data';
import { ABOUT } from './apps';
import { Btn, CARD, TabHeading } from '@shared/components/prodesk/ui';
import type { DeskHome } from './use-desk';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });

export function BillingTab({ brand, home, onDiscover }: { brand: Brand; home: DeskHome; onDiscover: () => void }) {
  const trpc = useTRPC();
  const { data: held } = useQuery(trpc.featureSubscriptions.myForBrand.queryOptions({ brandId: brand.id }));
  const prices = useAppPrices();

  const lines = [
    ...(home.addey ? [{ app: 'addey' as const, units: home.addey.liveCodes, monthly: home.addey.monthly }] : []),
    ...(home.sigkitt ? [{ app: 'sigkitt' as const, units: home.sigkitt.people, monthly: home.sigkitt.monthly }] : []),
  ];
  const total = lines.reduce((n, l) => n + (l.monthly?.amount ?? 0), 0);
  const currency = lines.find((l) => l.monthly)?.monthly?.currency;
  const next = held?.subscriptions
    .filter((s) => s.active && !s.cancelAtPeriodEnd && s.currentPeriodEnd)
    .map((s) => s.currentPeriodEnd!)
    .sort()[0];

  const rate = (app: DeskApp) => {
    const price = prices?.[ABOUT[app].price];
    if (!price) return PRODESK_APPS[app].kind;
    const each = `${formatPrice(price.amount, price.currency)} per ${ABOUT[app].unit}`;
    const campaign = app === 'addey' ? prices?.addeyLiveCampaign : null;
    return `${each}${campaign ? ` & ${formatPrice(campaign.amount, campaign.currency)} per live campaign` : ''} a month`;
  };

  return (
    <>
      <TabHeading title="Billing & apps" sub="Building is free. You only pay for what’s live." />
      <section className="rounded-[12px] bg-[#121414] p-5 text-white">
        <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#b3b8b9]">
          {next ? `Next payment · ${day(next)}` : 'Each month'}
        </p>
        <p className="mt-1.5 text-[30px] font-semibold leading-9 tracking-[-0.02em]">{formatPrice(total, currency)}</p>
        <p className="mt-1 text-[12px] text-[#b3b8b9]">For {brand.name}, with everything that’s live today.</p>
      </section>

      <section className={cn(CARD, 'mt-4')}>
        <h3 className="border-b border-[#eceeee] px-4 py-3 text-[13px] font-semibold">Apps</h3>
        <ul className="divide-y divide-[#f0f2f2]">
          {lines.map((l) => (
            <li key={l.app} className="flex items-center gap-3 px-4 py-3">
              <AppTile app={l.app} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{PRODESK_APPS[l.app].name}</p>
                <p className="text-[12px] text-[#6c7272]">
                  {formatNumber(l.units)} {l.app === 'addey' ? 'live' : l.units === 1 ? 'person' : 'people'} · {rate(l.app)}
                </p>
              </div>
              {l.monthly && <p className="text-[13px] font-medium">{formatPrice(l.monthly.amount, l.monthly.currency)}</p>}
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-[13px] font-medium">More apps</p>
              <p className="text-[12px] text-[#6c7272]">Added here when they launch.</p>
            </div>
            <Btn look="outline" onClick={onDiscover}>
              Discover
            </Btn>
          </li>
        </ul>
      </section>

      <div className="mt-6 space-y-6">
        <FeatureSubscriptionsSection brandId={brand.id} />
        <ExploreFeatureSubscriptions brandId={brand.id} />
      </div>
    </>
  );
}
