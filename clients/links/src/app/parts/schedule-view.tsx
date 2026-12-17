/** A campaign's schedule to look at: the chip, the list, the bars with the code. */
import type { ReactNode } from 'react';
import { cn } from '@shared/lib/utils';
import { CARD, Chip } from '@shared/components/prodesk/ui';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { activeWindow } from '@server/modules/short-links/campaign-schedule';
import { isDown } from '@server/modules/short-links/code-state';
import { useAddey } from '../addey';
import { bareUrl, dayMonth, dayTime, shortDisplay, type Campaign, type CampaignDetail } from '../format';
import { CodeChip, Dot } from './code-chip';
import { dated, windowName, type Between, type Schedule } from './schedule';
import { barsOf, fallbackLabel } from './schedule-editor';
import { Timeline, stretchOf } from '@shared/components/prodesk/timeline';

/** Live with what's on now, or when it starts. */
export function CampaignChip({ campaign }: { campaign: Campaign | CampaignDetail }) {
  const { timeZone } = useAddey();
  if (!campaign.isActive || isDown(campaign)) return <CodeChip code={campaign} />;
  const now = new Date();
  const on = activeWindow(campaign.windows, now);
  const next = nextWindow(campaign.windows, now);
  const begun = campaign.windows.some((w) => w.startsAt <= now);
  return (
    <Chip tone={on || !next || begun ? 'green' : 'blue'}>
      <Dot />
      <span className="max-w-[150px] truncate">
        {on ? `Live · ${on.label || 'on now'}` : !next ? 'Live · fallback' : begun ? `Live · next ${dayMonth(next.startsAt, timeZone)}` : `Starts ${dayMonth(next.startsAt, timeZone)}`}
      </span>
    </Chip>
  );
}

/** The soonest window still to come. */
export const nextWindow = <W extends { startsAt: Date }>(windows: readonly W[], now = new Date()): W | undefined =>
  windows.filter((w) => w.startsAt > now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];

/** Every window and what shows between them. `end` is what goes on the right of one. */
export function WindowRows({ schedule, end }: { schedule: Schedule; end?: (windowId: string | undefined) => ReactNode }) {
  const { timeZone } = useAddey();
  return (
    <ul className="divide-y divide-[#eceeee]">
      {dated(schedule.windows, timeZone).map((w) => (
        <WindowRow key={w.key} colour={w.color} name={windowName(w)} when={`${dayTime(w.startsAt, timeZone)} – ${dayTime(w.endsAt, timeZone)}`} to={`→ ${bareUrl(w.url)}`}>
          {end?.(w.id)}
        </WindowRow>
      ))}
      <WindowRow name="Fallback" when="Any other time" to={betweenText(schedule.between)} />
    </ul>
  );
}

const betweenText = ({ mode, url, text }: Between) => (mode === 'url' ? `→ ${bareUrl(url)}` : `“${text.trim()}”`);

function WindowRow({ colour = '#d5d9da', name, when, to, children }: { colour?: string; name: string; when: string; to: string; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} />
      <div className="min-w-0 flex-1 text-[12.5px] leading-[18px]">
        <p className="truncate text-[13px] font-medium">{name}</p>
        <p className="text-[#4b4f4f]">{when}</p>
        <p className="truncate text-[#6c7272]" title={to}>
          {to}
        </p>
      </div>
      {children !== undefined && <span className="shrink-0 text-[13px] font-medium tabular-nums">{children}</span>}
    </li>
  );
}

/** The bars for one schedule, with the dates around them. */
export function ScheduleBars({ schedule, className }: { schedule: Schedule; className?: string }) {
  const { timeZone } = useAddey();
  const windows = dated(schedule.windows, timeZone);
  return (
    <Timeline
      timeZone={timeZone}
      stretch={stretchOf(windows)}
      rows={[{ id: 'schedule', bars: barsOf(windows), fallback: fallbackLabel(schedule.between) }]}
      className={className}
    />
  );
}

/** Beside the schedule while it's being made or changed. */
export function SchedulePreview({
  slug,
  qrConfig,
  schedule,
  children,
}: {
  slug: string;
  qrConfig: QrConfig | null;
  schedule: Schedule;
  children?: ReactNode;
}) {
  return (
    <section aria-label="Preview" className={cn(CARD, 'p-4')}>
      <h2 className="mb-3 text-[13.5px] font-semibold">Preview</h2>
      <ScheduleBars schedule={schedule} />
      <div className="mt-4 flex items-center gap-3 rounded-[10px] bg-[#f5f6f6] p-3">
        <CodeQr slug={slug} config={qrConfig ?? {}} size={64} />
        <div className="min-w-0 text-[12.5px] leading-[18px]">
          <p className="font-semibold">One code, every campaign</p>
          <p className="text-[#5b6060]">Print it once. It switches pages on time.</p>
          <p className="truncate text-[#0e7ca8]">{shortDisplay(slug)}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
