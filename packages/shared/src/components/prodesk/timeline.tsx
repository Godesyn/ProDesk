import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { contrast } from '@server/lib/colour';
import { dayIn, startOfDay } from '@server/modules/desk/time-zone';
import { dayTime } from '../../lib/desk-format';
import { cn } from '../../lib/utils';

const DAY = 86_400_000;

export interface Bar {
  id: string;
  label: string;
  color: string;
  startsAt: Date;
  endsAt: Date;
}

export interface TimelineRow {
  id: string;
  name?: ReactNode;
  href?: string;
  bars: Bar[];
  /** Shown behind the bars: what people get when nothing is scheduled. */
  fallback: string;
}

export interface Stretch {
  from: Date;
  to: Date;
}

/** Midnight on the first of a month, `months` from the one `at` is in. */
function monthStart(timeZone: string, at: Date, months: number): Date {
  const [year, month] = dayIn(timeZone, at).split('-').map(Number);
  const first = new Date(Date.UTC(year!, month! - 1 + months, 1));
  return startOfDay(timeZone, first.toISOString().slice(0, 10));
}

/** This month, or this month and the two after it. */
export const monthsFrom = (timeZone: string, months: number, now = new Date()): Stretch => ({
  from: monthStart(timeZone, now, 0),
  to: monthStart(timeZone, now, months),
});

/** Everything in these windows and today, with a little air on both sides. */
export function stretchOf(bars: readonly { startsAt: Date; endsAt: Date }[], now = new Date()): Stretch {
  const from = Math.min(now.getTime(), ...bars.map((b) => b.startsAt.getTime()));
  const to = Math.max(now.getTime() + 30 * DAY, ...bars.map((b) => b.endsAt.getTime()));
  const air = (to - from) * 0.04;
  return { from: new Date(from - air), to: new Date(to + air) };
}

/** The dates along the top: months for a long stretch, weeks for a short one. */
function ticks({ from, to }: Stretch, timeZone: string): { at: Date; label: string }[] {
  const days = (to.getTime() - from.getTime()) / DAY;
  const label = (at: Date, options: Intl.DateTimeFormatOptions) => at.toLocaleDateString('en-AU', { timeZone, ...options });
  if (days > 62) {
    const step = Math.max(1, Math.ceil(days / 31 / 8));
    const all: { at: Date; label: string }[] = [];
    for (let i = 0; ; i += step) {
      const at = monthStart(timeZone, from, i);
      if (at >= to) return all.filter((t) => t.at >= from);
      all.push({ at, label: label(at, { month: 'short' }) });
    }
  }
  const step = days > 31 ? 14 : 7;
  const first = Date.parse(`${dayIn(timeZone, from)}T00:00:00Z`);
  return Array.from({ length: Math.ceil(days / step) }, (_, i) => startOfDay(timeZone, new Date(first + i * step * DAY).toISOString().slice(0, 10)))
    .filter((at) => at >= from && at < to)
    .map((at) => ({ at, label: label(at, { day: 'numeric', month: 'short' }) }));
}

const barsIn = (row: TimelineRow, { from, to }: Stretch) =>
  row.bars.filter((b) => b.endsAt > from && b.startsAt < to).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

/** Named where there's most room for it between the bars, or not at all. */
function Fallback({ label, taken }: { label: string; taken: [from: number, to: number][] }) {
  let end = 0;
  const free = [...taken, [100, 100] as const].map(([from, to]) => {
    const gap = { left: end, width: from - end };
    end = Math.max(end, to);
    return gap;
  });
  const { left, width } = free.reduce((a, b) => (b.width > a.width ? b : a));
  if (width < 15) return null;
  return (
    <span className="absolute inset-y-0 flex items-center text-[#5b6060]" style={{ left: `${left}%`, width: `${width}%` }}>
      <span className="truncate px-2.5">{label}</span>
    </span>
  );
}

/** Coloured bars along a calendar. What they say is always in a list nearby too. */
export function Timeline({ rows, stretch, timeZone, className }: { rows: TimelineRow[]; stretch: Stretch; timeZone: string; className?: string }) {
  const now = new Date();
  const span = stretch.to.getTime() - stretch.from.getTime();
  const x = (at: Date) => Math.min(100, Math.max(0, ((at.getTime() - stretch.from.getTime()) / span) * 100));
  const named = rows.some((r) => r.name);
  const columns = cn(named && 'md:grid md:grid-cols-[132px_minmax(0,1fr)] md:items-center md:gap-3');
  const showNow = now >= stretch.from && now < stretch.to;

  return (
    <div className={cn('text-[11px]', className)}>
      <div className={columns} aria-hidden>
        {named && <span />}
        <div className="relative h-5 text-[#6c7272]">
          {ticks(stretch, timeZone).map((t) => (
            <span key={t.at.getTime()} className="absolute whitespace-nowrap" style={{ left: `${x(t.at)}%` }}>
              {t.label}
            </span>
          ))}
        </div>
      </div>
      <ul className="space-y-2.5">
        {rows.map((row) => (
          <li key={row.id} className={columns}>
            {named &&
              (row.href ? (
                <Link
                  href={row.href}
                  className="mb-1 block truncate text-[12.5px] font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414] md:mb-0"
                >
                  {row.name}
                </Link>
              ) : (
                <span className="mb-1 block truncate text-[12.5px] font-medium md:mb-0">{row.name}</span>
              ))}
            <div className="relative h-8 overflow-hidden rounded-[6px] bg-[#eceeee]">
              <Fallback label={row.fallback} taken={barsIn(row, stretch).map((b) => [x(b.startsAt), x(b.endsAt)])} />
              {barsIn(row, stretch).map((b) => (
                <span
                  key={b.id}
                  title={`${b.label} · ${dayTime(b.startsAt, timeZone)} – ${dayTime(b.endsAt, timeZone)}`}
                  className="absolute inset-y-0 flex items-center rounded-[6px] border-r-2 border-white font-medium"
                  style={{
                    left: `${x(b.startsAt)}%`,
                    width: `${Math.max(0.8, x(b.endsAt) - x(b.startsAt))}%`,
                    background: b.color,
                    color: contrast('#ffffff', b.color) >= 4 ? '#ffffff' : '#121414',
                  }}
                >
                  <span className="truncate px-2.5">{b.label}</span>
                </span>
              ))}
              {showNow && (
                <span className="absolute inset-y-0 w-0.5 bg-[#d92d20] shadow-[0_0_0_1.5px_#fff]" style={{ left: `${x(now)}%` }} aria-hidden />
              )}
            </div>
          </li>
        ))}
      </ul>
      {showNow && (
        <div className={columns} aria-hidden>
          {named && <span />}
          <div className="relative h-5">
            <span className="absolute top-1 -translate-x-1/2 font-semibold text-[#b42318]" style={{ left: `clamp(12px, ${x(now)}%, calc(100% - 12px))` }}>
              Now
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
