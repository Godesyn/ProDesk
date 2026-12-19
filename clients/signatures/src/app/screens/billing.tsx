/** SigKitt's part of the bill. Only the owner and admins get here. */
import { useId } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from '@shared/components/icons';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { BillBox, CardBox, InvoiceList, PlanBox, PricingTicks, useAppPlan } from '@shared/components/prodesk/billing';
import { dayLabel } from '@shared/components/prodesk/clicks-chart';
import { Note, PageHead } from '@shared/components/prodesk/page';
import { Btn, EYEBROW, buttonClass } from '@shared/components/prodesk/ui';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { PRODESK_ORIGINS } from '@shared/lib/origins';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { dayIn } from '@server/modules/desk/time-zone';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

export function BillingPage() {
  const trpc = useTRPC();
  const { brand, overview, price, free, timeZone } = useSigkitt();
  const { afterBillingChange } = useSigkittInvalidate();
  const openCrossApp = useCrossAppOpen();
  const plan = useAppPlan(brand.id, 'email_signatures');
  const { sub } = plan;
  const invoices = useQuery(trpc.signatures.invoices.queryOptions({ brandId: brand.id }));
  const seats = useQuery(trpc.sigkitt.seats.queryOptions({ brandId: brand.id }));
  const waiting = seats.data?.waiting.length ?? 0;
  return (
    <>
      <PageHead title="Billing" sub={`What SigKitt costs ${brand.name}. One invoice for all ProDesk apps.`}>
        <Btn look="outline" onClick={() => void openCrossApp(PRODESK_ORIGINS.dashboard, '/settings/billing')}>
          Open ProDesk billing <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Btn>
      </PageHead>
      {waiting > 0 && (
        <Note tone="amber" className="mb-4" title={`${plural(waiting, 'person is', 'people are')} waiting for a card`}>
          Add one below and their signatures go out straight away.
        </Note>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Cost endsOn={sub?.active && sub.cancelAtPeriodEnd ? sub.currentPeriodEnd : null} />
        <PricingTicks
          title="How SigKitt pricing works"
          lines={[
            price && !free && `${price} a month for each person with a signature`,
            'Designing, previewing and saving is free',
            'Departments, campaigns, analytics and AI are included',
            'Remove someone and their seat stops the next day',
          ]}
        />
      </div>
      {!free && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CardBox brandId={brand.id} without="You only need one when you add people." />
          <PlanBox
            app="sigkitt"
            brandId={brand.id}
            plan={plan}
            isOwner={overview.isOwner}
            timeZone={timeZone}
            priceId={overview.money?.priceId ?? null}
            onChanged={afterBillingChange}
            words={{
              running: 'It grows and shrinks with your team. With nobody added, you pay nothing.',
              ending: 'Your seats are paid for until then. Carry on to keep banners and click counts after that.',
              ended: 'Start again to add people.',
              unstarted: 'It starts when you add a card. Until then, nobody is charged.',
              stopping: (until) => `Banners and click counts keep working until ${until}. Your designs stay here.`,
              started: 'You can add people now',
            }}
          />
        </div>
      )}
      {(seats.data?.changes.length ?? 0) > 1 && <SeatsOverTime changes={seats.data!.changes} />}
      <InvoiceList
        className="mt-4"
        invoices={invoices.data}
        failed={invoices.isError}
        onRetry={() => void invoices.refetch()}
        timeZone={timeZone}
        empty={overview.counts?.seats ? 'Your invoices show up here as soon as the first one is sent.' : 'Designing is free. Billing starts when you add your team.'}
      />
      {!overview.counts?.seats && (
        <p className="mt-3 text-center">
          <Link href="/team" className={buttonClass('outline')}>
            Add people
          </Link>
        </p>
      )}
    </>
  );
}

function Cost({ endsOn }: { endsOn: Date | string | null }) {
  const { overview, price, free, timeZone } = useSigkitt();
  const { money, counts } = overview;
  const seats = counts?.seats ?? 0;
  const total = formatPrice(money?.monthly ?? 0, money?.currency);
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[12px] bg-[linear-gradient(120deg,#2b1648,#4d2a80)] p-5 text-white">
      <div>
        <p className={cn(EYEBROW, 'text-[#cdbbe8]')}>Each month</p>
        <p className="mt-1.5 text-[34px] font-semibold leading-10 tracking-[-0.02em]">{free ? 'Free' : total}</p>
        <p className="mt-1 text-[12.5px] leading-[18px] text-[#cdbbe8]">
          {free
            ? 'Everything in SigKitt is free during the beta.'
            : endsOn
              ? `Ends ${dayMonth(endsOn, timeZone)}`
              : money?.nextInvoiceOn
                ? `Next invoice ${dayMonth(money.nextInvoiceOn, timeZone)}`
                : 'For everyone who has a signature today'}
        </p>
      </div>
      <dl className="min-w-[200px] space-y-1.5 text-[13px]">
        <div className="flex justify-between gap-6">
          <dt>
            {plural(seats, 'seat')}
            {!free && price && ` × ${price}`}
          </dt>
          {!free && <dd className="font-medium">{total}</dd>}
        </div>
        <div className="flex justify-between gap-6 text-[#cdbbe8]">
          <dt>Campaigns and departments</dt>
          <dd>Included</dd>
        </div>
      </dl>
    </section>
  );
}

const W = 600;
const H = 120;

/** How many seats there were, day by day: flat until somebody joins or leaves. */
function SeatsOverTime({ changes }: { changes: { day: string; seats: number }[] }) {
  const { timeZone } = useSigkitt();
  const gradient = useId();
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const today = dayIn(timeZone, new Date());
  const from = day(changes[0]!.day);
  const span = Math.max(1, day(today) - from);
  const most = Math.max(...changes.map((c) => c.seats), 1);
  const x = (d: string) => ((day(d) - from) / span) * W;
  const y = (n: number) => 10 + (1 - n / most) * (H - 11);
  const line = changes.map((c, i) => `${i ? `H${x(c.day)}V` : `M0 `}${y(c.seats)}`).join('') + `H${W}`;
  return (
    <BillBox title="Seats over time" className="mt-4">
      <div className="relative" style={{ height: H }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--app-line)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--app-line)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line}V${H}H0Z`} fill={`url(#${gradient})`} />
          <path d={line} fill="none" stroke="var(--app-line)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {changes.map((c, i) => {
          const next = changes[i + 1]?.day ?? today;
          return (
            <span
              key={c.day}
              title={`${plural(c.seats, 'seat')} from ${dayLabel(c.day)}`}
              className="absolute inset-y-0 hover:bg-[#121414]/5"
              style={{ left: `${(x(c.day) / W) * 100}%`, width: `${((x(next) - x(c.day)) / W) * 100}%` }}
            />
          );
        })}
        <span className="pointer-events-none absolute left-0 top-[-6px] bg-white pr-1.5 text-[10.5px] text-[#6c7272]" aria-hidden>
          {most}
        </span>
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-[#6c7272]" aria-hidden>
        <span>{dayLabel(changes[0]!.day)}</span>
        <span>Today</span>
      </div>
      <p className="sr-only">{changes.map((c) => `From ${dayLabel(c.day)}: ${plural(c.seats, 'seat')}`).join('. ')}</p>
    </BillBox>
  );
}
