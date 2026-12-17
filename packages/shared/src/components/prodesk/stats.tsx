/** What the Analytics screens have in common: how far back, and how a total splits up. */
import { ChevronDown } from '../icons';
import { share } from '../../lib/desk-format';
import { cn, formatNumber } from '../../lib/utils';
import { Pick } from './page';
import { CARD } from './ui';

export type Range = '7' | '30' | '90';

export function RangePick({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  return (
    <Pick
      label="How far back"
      value={value}
      onChange={onChange}
      options={[
        { id: '7', name: '7d' },
        { id: '30', name: '30d' },
        { id: '90', name: '90d' },
      ]}
    />
  );
}

export interface Count {
  key: string;
  n: number;
}

/** How the clicks of a stretch split up. */
export interface Splits {
  windowClicks: number;
  byOs: Count[];
  byBrowser: Count[];
  byReferrer: Count[];
  /** Addey only: scanned, or clicked? */
  bySource?: Count[];
}

const countries = new Intl.DisplayNames(['en'], { type: 'region' });

/** "AU" → "Australia". Whatever isn't a country code stays as it is. */
export const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) ? (countries.of(code) ?? code) : code);

const DEVICES: Record<string, string> = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet', bot: 'Bots', other: 'Other' };
const SOURCES: Record<string, string> = { qr: 'Scanned the QR', link: 'Clicked the link' };

export const deviceName = (key: string) => DEVICES[key] ?? key;

/** How a total splits up, biggest first. */
export function Bars({
  title,
  rows,
  total,
  colour = 'var(--app,#4b4f4f)',
  name = (key) => key,
  className,
}: {
  title: string;
  rows: Count[];
  total: number;
  colour?: string;
  name?: (key: string) => string;
  className?: string;
}) {
  const most = Math.max(...rows.map((r) => r.n), 1);
  return (
    <section className={className}>
      <h2 className="text-[13.5px] font-semibold leading-5">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-[#6c7272]">Nothing to show yet.</p>
      ) : (
        <ul className="mt-2.5 space-y-2.5">
          {rows.map((r) => (
            <li key={r.key} title={`${formatNumber(r.n)} of ${formatNumber(total)}`}>
              <div className="flex justify-between gap-3 text-[12.5px] leading-[18px]">
                <span className="truncate">{name(r.key)}</span>
                <span className="font-medium tabular-nums">{share(r.n, total)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[#eceeee]" aria-hidden>
                <div className="h-full min-w-1 rounded-full" style={{ width: `${(r.n / most) * 100}%`, background: colour }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Browsers, systems, where people came from. For those who want it. */
export function MoreBreakdowns({ stats }: { stats: Splits }) {
  return (
    <details className={cn(CARD, 'group')}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[13.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:px-5">
        Browsers, systems and where people came from
        <ChevronDown className="h-4 w-4 shrink-0 text-[#6c7272] transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className={cn('grid grid-cols-1 gap-6 border-t border-[#eceeee] p-4 sm:grid-cols-2 md:p-5', stats.bySource ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
        {stats.bySource && (
          <Bars title="Scanned or clicked" rows={stats.bySource} total={stats.windowClicks} name={(k) => SOURCES[k] ?? k} />
        )}
        <Bars title="Came from" rows={stats.byReferrer} total={stats.windowClicks} />
        <Bars title="Browsers" rows={stats.byBrowser} total={stats.windowClicks} />
        <Bars title="Systems" rows={stats.byOs} total={stats.windowClicks} />
      </div>
    </details>
  );
}
