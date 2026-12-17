import { Suspense, lazy } from 'react';
import { Link, useSearchParams } from 'wouter';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChartNoAxesColumn, Download } from '@shared/components/icons';
import type { RouterOutputs } from '@server/trpc/router';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber, formatPrice } from '@shared/lib/utils';
import { Btn, CARD, EYEBROW, buttonClass } from '@shared/components/prodesk/ui';
import { ClicksChart } from '@shared/components/prodesk/clicks-chart';
import { useAddey } from '../addey';
import { change, plural, share, shortUrl } from '../format';
import { csvFile, saveFile } from '@shared/lib/files';
import { codeName, codePath } from '../parts/go-live';
import { PageHead, Pick, Stat } from '@shared/components/prodesk/page';
import { Bars, MoreBreakdowns, RangePick, countryName, deviceName, type Range } from '@shared/components/prodesk/stats';
import { StatRow } from '../parts/stats';
import { Empty, Grey, SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';

/** It brings the whole world with it, so only for people who open this page. */
const WorldMap = lazy(() => import('@shared/components/analytics/world-map'));

type Data = RouterOutputs['shortLinks']['analytics'];

export function AnalyticsPage() {
  const trpc = useTRPC();
  const { brand, overview, canEdit, free, entitlement } = useAddey();
  const { counts, monthly } = overview;
  // In the address, so a look at one link and back keeps them.
  const [params, setParams] = useSearchParams();
  const asked = params.get('days');
  const range: Range = asked === '7' || asked === '90' ? asked : '30';
  const withBots = params.has('bots');
  const put = (next: { range?: Range; bots?: boolean }) => {
    const { range: days = range, bots = withBots } = next;
    setParams({ ...(days !== '30' && { days }), ...(bots && { bots: '1' }) }, { replace: true });
  };

  const stats = useQuery({
    ...trpc.shortLinks.analytics.queryOptions({ brandId: brand.id, days: Number(range), includeBots: withBots }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const s = stats.data;
  if (stats.isError && !s) return <SmallError what="the numbers" onRetry={() => void stats.refetch()} />;
  if (!s) return <SmallLoading />;

  if (s.totalClicks === 0 && s.windowClicks === 0 && s.botCount === 0) {
    return (
      <>
        <PageHead title="Analytics" sub={`All links and campaigns · ${brand.name}`} />
        <Empty
          icon={<ChartNoAxesColumn />}
          title="No scans yet"
          note="Bots are left out."
          actions={
            canEdit && (
              <Link href={counts.links + counts.campaigns ? '/' : '/new'} className={buttonClass('app')}>
                {counts.links + counts.campaigns ? 'Go to your links' : 'Make your first link'}
              </Link>
            )
          }
        >
          Print your code and scans show up here within a minute. Test it with your phone camera to see the first one.
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageHead title="Analytics" sub={`All links and campaigns · ${brand.name}`}>
        <Pick
          label="Who to count"
          value={withBots ? 'all' : 'people'}
          onChange={(v) => put({ bots: v === 'all' })}
          options={[
            { id: 'people', name: 'Humans' },
            { id: 'all', name: '+ Bots' },
          ]}
        />
        <RangePick value={range} onChange={(next) => put({ range: next })} />
        <Btn look="outline" disabled={s.windowClicks === 0} onClick={() => saveFile(exportFile(s))}>
          <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
        </Btn>
      </PageHead>

      <div className="space-y-5">
        <StatRow stats={s} withBots={withBots}>
          <Stat
            label="Live codes"
            value={
              <>
                {formatNumber(counts.live)}
                {counts.liveCampaigns > 0 && <span className="text-[14px] font-medium"> + {plural(counts.liveCampaigns, 'campaign')}</span>}
              </>
            }
            note={monthly ? (free ? 'Free during the beta' : `${formatPrice(monthly.amount, entitlement.currency)} a month`) : undefined}
          />
        </StatRow>

        {s.windowClicks === 0 ? (
          <section className={CARD}>
            <Empty
              icon={<ChartNoAxesColumn />}
              title={`Nothing in the last ${s.days} days`}
              actions={
                range !== '90' && (
                  <Btn look="outline" onClick={() => put({ range: '90' })}>
                    Show 90 days
                  </Btn>
                )
              }
            >
              {range !== '90' ? 'Try a longer stretch. ' : ''}Your codes have {plural(s.totalClicks, 'click')} in total.
            </Empty>
          </section>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <h2 className="text-[13.5px] font-semibold">Clicks vs scans</h2>
                <ClicksChart daily={s.series} withScans height={280} />
              </section>
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <h2 className="mb-2 text-[13.5px] font-semibold">Where people are</h2>
                <Suspense fallback={<Grey className="h-[150px]" />}>
                  <WorldMap data={s.byCountry.map((c) => ({ country: c.key, count: c.n }))} accentColor="#0e8fc7" />
                </Suspense>
                <Bars title="Top countries" rows={s.byCountry.slice(0, 4)} total={s.windowClicks} name={countryName} className="mt-3" />
              </section>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <TopCodes stats={s} />
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <Bars title="Devices" rows={s.byDevice} total={s.windowClicks} name={deviceName} colour="#121414" />
              </section>
            </div>
            <MoreBreakdowns stats={s} />
          </>
        )}

        <p className="text-center text-[12.5px] text-[#6c7272]">
          All time: {plural(s.totalClicks, 'click')} on {plural(s.totalLinks, 'code')}
          {s.totalLinks > 1 && `, about ${formatNumber(Math.round(s.totalClicks / s.totalLinks))} each`}.
        </p>
      </div>
    </>
  );
}

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_80px_80px_80px]';

function TopCodes({ stats }: { stats: Data }) {
  return (
    <section className={CARD}>
      <h2 className="px-4 pt-4 text-[13.5px] font-semibold md:px-5">Top codes · {stats.days} days</h2>
      <div className={cn(EYEBROW, COLUMNS, 'border-b border-[#eceeee] px-4 pb-2 pt-3 text-right md:px-5 [&>:first-child]:text-left')} aria-hidden>
        <span>Code</span>
        <span>Clicks</span>
        <span>Scans</span>
        <span className="max-sm:hidden">Trend</span>
      </div>
      <ul className="divide-y divide-[#eceeee]">
        {stats.top.map((code) => {
          const trend = change(code.clicks, code.previous);
          return (
            <li key={code.id} className={cn(COLUMNS, 'relative px-4 py-2.5 text-right text-[13px] tabular-nums hover:bg-[#fafbfb] md:px-5')}>
              <Link
                href={codePath(code)}
                className="truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#121414]"
              >
                {codeName(code)}
              </Link>
              <span>{formatNumber(code.clicks)}</span>
              <span className="text-[#5b6060]">{formatNumber(code.scans)}</span>
              <span className={cn('max-sm:hidden', trend?.up ? 'font-medium text-[#117a46]' : 'text-[#5b6060]')}>
                {trend ? trend.text : code.previous ? '—' : 'New'}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const SOURCE_NAMES: Record<string, string> = { qr: 'QR scan', link: 'Link click' };

/** Everything on the page as one spreadsheet. */
function exportFile(s: Data): File {
  const split = (title: string, rows: { key: string; n: number }[], name = (key: string) => key) => [
    null,
    [title, 'Clicks', 'Share'],
    ...rows.map((r) => [name(r.key), r.n, share(r.n, s.windowClicks)]),
  ];
  return csvFile(`addey-analytics-${s.days}-days.csv`, [
    ['Day', 'Clicks', 'QR scans', 'Unique visitors'],
    ...s.series.map((d) => [d.day, d.clicks, d.scans, d.unique]),
    null,
    ['Code', 'Short link', 'Clicks', 'QR scans', `Clicks in the ${s.days} days before`],
    ...s.top.map((c) => [codeName(c), shortUrl(c.slug), c.clicks, c.scans, c.previous]),
    ...split('Country', s.byCountry, countryName),
    ...split('Device', s.byDevice, deviceName),
    ...split('System', s.byOs),
    ...split('Browser', s.byBrowser),
    ...split('Came from', s.byReferrer),
    ...split('Scanned or clicked', s.bySource, (key) => SOURCE_NAMES[key] ?? key),
    null,
    ['All time', 'Clicks', 'Codes'],
    ['', s.totalClicks, s.totalLinks],
  ]);
}
