/** A campaign's schedule while someone is changing it. Times are the brand's wall clock. */
import { fromWallClock, wallClock } from '@server/modules/desk/time-zone';
import { bareUrl, dayTime, pageOf, toAddress, type CampaignDetail } from '../format';

export interface WindowDraft {
  /** The saved window this changes; none for a new one. */
  id?: string;
  /** When the saved one runs, to the second: the fields only show minutes. */
  was?: { startsAt: Date; endsAt: Date };
  key: string;
  label: string;
  color: string;
  url: string;
  /** "2026-12-01T09:00". */
  starts: string;
  ends: string;
}

/** What people see when nothing is scheduled: a page, or a message. */
export interface Between {
  mode: 'url' | 'text';
  url: string;
  text: string;
}

export interface Schedule {
  windows: WindowDraft[];
  between: Between;
}

/** In the order new windows take them, with their names for screen readers. */
export const COLOUR_NAMES = {
  '#1e8e57': 'Green',
  '#11506b': 'Navy',
  '#1fd6cc': 'Turquoise',
  '#a569f9': 'Purple',
  '#bdd72c': 'Lime',
  '#9ca1af': 'Grey',
  '#111418': 'Black',
};
export const WINDOW_COLOURS = Object.keys(COLOUR_NAMES) as (keyof typeof COLOUR_NAMES)[];

export const EMPTY_SCHEDULE: Schedule = { windows: [], between: { mode: 'url', url: '', text: '' } };

/** The saved one, ready to show or change. */
export function scheduleOf(
  campaign: {
    windows: readonly Pick<CampaignDetail['windows'][number], 'id' | 'label' | 'color' | 'destinationUrl' | 'startsAt' | 'endsAt'>[];
    destinationUrl: string | null;
    fallbackText: string | null;
  },
  timeZone: string,
): Schedule {
  return {
    windows: campaign.windows.map((w, i) => ({
      id: w.id,
      was: { startsAt: w.startsAt, endsAt: w.endsAt },
      key: w.id,
      label: w.label ?? '',
      // Windows from before colours existed get one by their place in line.
      color: w.color ?? WINDOW_COLOURS[i % WINDOW_COLOURS.length]!,
      url: w.destinationUrl,
      starts: wallClock(timeZone, w.startsAt),
      ends: wallClock(timeZone, w.endsAt),
    })),
    between: { mode: campaign.fallbackText ? 'text' : 'url', url: campaign.destinationUrl ?? '', text: campaign.fallbackText ?? '' },
  };
}

export interface Dated extends WindowDraft {
  startsAt: Date;
  endsAt: Date;
}

/** With real moments, in order. Leaves out windows that aren't filled in yet. */
export function dated(windows: readonly WindowDraft[], timeZone: string): Dated[] {
  const moment = (wall: string, was?: Date) => (was && wallClock(timeZone, was) === wall ? was : fromWallClock(timeZone, wall));
  return windows
    .filter((w) => w.starts && w.ends)
    .map((w) => ({ ...w, startsAt: moment(w.starts, w.was?.startsAt), endsAt: moment(w.ends, w.was?.endsAt) }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export const undated = ({ startsAt, endsAt, ...w }: Dated, timeZone: string): WindowDraft => ({
  ...w,
  starts: wallClock(timeZone, startsAt),
  ends: wallClock(timeZone, endsAt),
});

export const isOn = (w: { startsAt: Date; endsAt: Date }, now = new Date()) => w.startsAt <= now && w.endsAt > now;
export const isOver = (w: { endsAt: Date }, now = new Date()) => w.endsAt <= now;

export const windowName = (w: { label: string }) => w.label.trim() || 'This window';

/** What's missing before this schedule can be saved; null when nothing is. */
export function scheduleIssue({ windows, between }: Schedule): string | null {
  if (windows.length === 0) return 'Add at least one window.';
  if (between.mode === 'url' ? !toAddress(between.url) : !between.text.trim()) {
    return 'Say what people should see when nothing is scheduled.';
  }
  return null;
}

/** As the server takes it. Call it only when there is no issue. */
export function toSave({ windows, between }: Schedule, timeZone: string) {
  return {
    windows: dated(windows, timeZone).map((w) => ({
      id: w.id,
      label: w.label.trim() || null,
      color: w.color,
      destinationUrl: toAddress(w.url)!,
      startsAt: w.startsAt,
      endsAt: w.endsAt,
    })),
    ...(between.mode === 'url' ? { fallbackUrl: toAddress(between.url)! } : { fallbackText: between.text.trim() }),
  };
}

const pageShown = (url: string) => pageOf(toAddress(url) ?? url);

/** What's different, one line each, in words. Empty when nothing is. */
export function changesBetween(before: Schedule, after: Schedule, timeZone: string): string[] {
  const was = new Map(dated(before.windows, timeZone).map((w) => [w.key, w]));
  const now = dated(after.windows, timeZone);
  const at = (date: Date) => dayTime(date, timeZone);
  const lines = now.flatMap((w) => {
    const old = was.get(w.key);
    const name = windowName(w);
    if (!old) return [`${name} added, ${at(w.startsAt)} – ${at(w.endsAt)}`];
    return [
      old.label.trim() !== w.label.trim() && `${windowName(old)} is now called ${name}`,
      old.startsAt.getTime() !== w.startsAt.getTime() && `${name} now starts ${at(w.startsAt)} (was ${at(old.startsAt)})`,
      old.endsAt.getTime() !== w.endsAt.getTime() && `${name} now ends ${at(w.endsAt)} (was ${at(old.endsAt)})`,
      toAddress(old.url) !== toAddress(w.url) && `${name} now opens ${pageShown(w.url)} (was ${pageShown(old.url)})`,
      old.color !== w.color && `${name} has a new colour`,
    ].filter((line): line is string => !!line);
  });
  const kept = new Set(now.map((w) => w.key));
  for (const old of was.values()) if (!kept.has(old.key)) lines.push(`${windowName(old)} removed`);

  const says = ({ mode, url, text }: Between) => (mode === 'url' ? (toAddress(url) ?? '') : text.trim());
  if (before.between.mode !== after.between.mode || says(before.between) !== says(after.between)) {
    lines.push(
      after.between.mode === 'url'
        ? `When nothing is scheduled, people now go to ${bareUrl(after.between.url)}`
        : 'When nothing is scheduled, people now see your new message',
    );
  }
  return lines;
}
