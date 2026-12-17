import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { QrCode } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import type { QrConfig } from '@shared/components/prodesk/code-qr';
import { ClicksChart } from '@shared/components/prodesk/clicks-chart';
import { codeState } from '@server/modules/short-links/code-state';
import { dayIn } from '@server/modules/desk/time-zone';
import { useAddey } from '../addey';
import { plural } from '../format';
import { downloadQr } from './actions';
import { Stat } from '@shared/components/prodesk/page';
import { Bars, MoreBreakdowns, RangePick, countryName, deviceName, type Range } from '@shared/components/prodesk/stats';
import { StatRow } from './stats';
import { Empty, Grey } from '@shared/components/prodesk/states';
import { SmallError } from './states';

interface Code {
  id: string;
  slug: string;
  qrConfig: QrConfig | null;
  isActive: boolean;
  firstLiveAt: Date | string | null;
}

/** How one code is doing. `children` goes under the chart. */
export function CodeNumbers({ code, children }: { code: Code; children?: ReactNode }) {
  const trpc = useTRPC();
  const [range, setRange] = useState<Range>('30');
  const stats = useQuery({
    ...trpc.shortLinks.linkAnalytics.queryOptions({ linkId: code.id, days: Number(range) }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const s = stats.data;
  if (stats.isError && !s) return <SmallError what="the numbers" onRetry={() => void stats.refetch()} />;
  if (!s) return <Grey className="h-[360px]" />;

  if (s.totalClicks === 0 && s.botCount === 0) {
    return (
      <div className="min-w-0 space-y-5">
        <section className={CARD}>
          <Empty
            icon={<QrCode />}
            title={codeState(code) === 'draft' ? 'Ready when you are' : 'No scans yet'}
            note="Bots are left out."
            actions={
              <Btn look="outline" onClick={() => void downloadQr(code.slug, code.qrConfig, 'png')}>
                Download QR
              </Btn>
            }
          >
            {codeState(code) === 'draft'
              ? 'Switch it on, then print it. Scans show up here within a minute.'
              : 'Print your code and scans show up here within a minute. Test it with your phone camera to see the first one.'}
          </Empty>
        </section>
        {children}
      </div>
    );
  }

  const peak = s.series.reduce((best, d) => (d.clicks > best.clicks ? d : best));
  return (
    <div className="min-w-0 space-y-5">
      <StatRow stats={s}>
        <Stat
          label="Peak day"
          value={peak.clicks ? <PeakDay day={peak.day} /> : '—'}
          note={peak.clicks ? plural(peak.clicks, 'click') : 'Nothing in this stretch'}
        />
      </StatRow>
      <section className={cn(CARD, 'p-4 md:p-5')}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[13.5px] font-semibold">Clicks per day</h2>
          <RangePick value={range} onChange={setRange} />
        </div>
        {s.windowClicks ? (
          <ClicksChart daily={s.series} height={150} />
        ) : (
          <div className="py-8 text-center text-[13px] text-[#6c7272]">
            <p>
              Nothing in the last {s.days} days. This code has {plural(s.totalClicks, 'click')} in total.
            </p>
            {range !== '90' && (
              <Btn look="outline" className="mt-3" onClick={() => setRange('90')}>
                Show 90 days
              </Btn>
            )}
          </div>
        )}
      </section>
      {children}
      {s.windowClicks > 0 && (
        <>
          <div className={cn(CARD, 'grid grid-cols-1 gap-6 p-4 sm:grid-cols-2 md:p-5')}>
            <Bars title="Top countries" rows={s.byCountry.slice(0, 5)} total={s.windowClicks} name={countryName} />
            <Bars title="Devices" rows={s.byDevice} total={s.windowClicks} name={deviceName} colour="#121414" />
          </div>
          <MoreBreakdowns stats={s} />
        </>
      )}
    </div>
  );
}

/** "Sat 5 Dec", or "Today". */
function PeakDay({ day }: { day: string }) {
  const { timeZone } = useAddey();
  if (day === dayIn(timeZone, new Date())) return <>Today</>;
  return <>{new Date(`${day}T00:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</>;
}
