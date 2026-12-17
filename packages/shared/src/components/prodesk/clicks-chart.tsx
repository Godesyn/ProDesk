import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn, formatNumber } from '../../lib/utils';

/** The app's own colour, in a shade that's readable as a thin line (see page.tsx). */
const CLICKS = 'var(--app-line,#0e8fc7)';
const SCANS = '#b45309';
const W = 600;
const TOP = 10;

/** A day such as "2026-12-01" as "1 Dec". The day is already in the brand's time zone. */
export const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const count = (n: number, word: string) => `${formatNumber(n)} ${n === 1 ? word : `${word}s`}`;

interface Day {
  day: string;
  clicks: number;
  scans?: number;
}

/**
 * Clicks per day, and how many of them were scans when `withScans`. The lines
 * stretch with the card; their labels are HTML so they don't.
 */
export function ClicksChart({ daily, withScans = false, height = 120 }: { daily: Day[]; withScans?: boolean; height?: number }) {
  const gradient = useId();
  const [at, setAt] = useState<number | null>(null);
  const last = daily.length - 1;
  const max = Math.max(...daily.map((d) => d.clicks), 1);
  const x = (i: number) => (i / last) * 100;
  const y = (n: number) => TOP + (1 - n / max) * (height - TOP - 1);

  const path = (of: (d: Day) => number) => daily.map((d, i) => `${i ? 'L' : 'M'}${(x(i) * W) / 100} ${y(of(d))}`).join('');
  const line = path((d) => d.clicks);
  // Switching to a shorter range can leave the pointer past the end.
  const point = at === null ? null : (daily[at] ?? null);
  const said = (d: Day) =>
    `${dayLabel(d.day)}: ${count(d.clicks, 'click')}${withScans ? `, ${count(d.scans ?? 0, 'scan')}` : ''}`;

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const step = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    setAt((i) => Math.min(last, Math.max(0, (i ?? last) + by)));
  };

  return (
    <figure>
      {withScans && (
        <div className="mb-2 flex justify-end gap-4 text-[11.5px] text-[#4b4f4f]" aria-hidden>
          <Key colour={CLICKS} label="Clicks" />
          <Key colour={SCANS} label="Scans" dashed />
        </div>
      )}
      <div
        className="relative touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
        style={{ height }}
        tabIndex={0}
        role="slider"
        aria-label={`Clicks per day, last ${daily.length} days`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={point ? at! : last}
        aria-valuetext={said(point ?? daily[last]!)}
        onPointerMove={follow}
        onPointerDown={follow}
        onPointerLeave={() => setAt(null)}
        onKeyDown={step}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setAt(last)}
        onBlur={() => setAt(null)}
      >
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={CLICKS} stopOpacity="0.2" />
              <stop offset="1" stopColor={CLICKS} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[TOP, (TOP + height - 1) / 2, height - 1].map((gy) => (
            <line key={gy} x1="0" x2={W} y1={gy} y2={gy} stroke="#eceeee" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={`${line}L${W} ${height}L0 ${height}Z`} fill={`url(#${gradient})`} />
          <path d={line} fill="none" stroke={CLICKS} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {withScans && (
            <path
              d={path((d) => d.scans ?? 0)}
              fill="none"
              stroke={SCANS}
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        <span className="pointer-events-none absolute left-0 top-[-6px] bg-white pr-1.5 text-[10.5px] text-[#6c7272]" aria-hidden>
          {formatNumber(max)}
        </span>
        {point && (
          <div className="pointer-events-none absolute inset-y-0" style={{ left: `${x(at!)}%` }} aria-hidden>
            <span className="absolute inset-y-0 w-px bg-[#9aa0a0]" />
            <Dot top={y(point.clicks)} colour={CLICKS} />
            {withScans && <Dot top={y(point.scans ?? 0)} colour={SCANS} />}
            <span
              className="absolute top-1 whitespace-nowrap rounded-[6px] border border-[#e2e4e5] bg-white px-2 py-1 text-[11px] leading-4 shadow-[0_4px_14px_rgba(0,0,0,.1)]"
              style={x(at!) > 50 ? { right: 10 } : { left: 10 }}
            >
              <b className="block font-semibold text-[#121414]">{count(point.clicks, 'click')}</b>
              {withScans && <span className="block text-[#121414]">{count(point.scans ?? 0, 'scan')}</span>}
              <span className="text-[#6c7272]">{dayLabel(point.day)}</span>
            </span>
          </div>
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-[#6c7272]" aria-hidden>
        <span>{dayLabel(daily[0]!.day)}</span>
        <span>{dayLabel(daily[last]!.day)}</span>
      </div>
      <table className="sr-only">
        <caption>Clicks per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Clicks</th>
            {withScans && <th scope="col">Scans</th>}
          </tr>
        </thead>
        <tbody>
          {daily.map((d) => (
            <tr key={d.day}>
              <th scope="row">{dayLabel(d.day)}</th>
              <td>{d.clicks}</td>
              {withScans && <td>{d.scans ?? 0}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Key({ colour, label, dashed }: { colour: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('w-5 border-t-2', dashed && 'border-dashed')} style={{ borderColor: colour }} />
      {label}
    </span>
  );
}

function Dot({ top, colour }: { top: number; colour: string }) {
  return (
    <span
      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
      style={{ top, background: colour }}
    />
  );
}

/** The last few days as a line with no numbers: is it going up or down? */
export function Spark({ values, className }: { values: readonly number[]; className?: string }) {
  const max = Math.max(...values);
  const at = (n: number, i: number) => `${(i / (values.length - 1)) * 100},${max ? 18 - (n / max) * 16 : 10}`;
  return (
    <svg
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      role="img"
      aria-label={max ? `Clicks a day: ${values.join(', ')}` : 'No clicks'}
      className={cn('h-5 w-[72px] overflow-visible', className)}
    >
      <polyline
        points={values.map(at).join(' ')}
        fill="none"
        stroke={max ? CLICKS : '#cfd2d3'}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
