import { plural } from '@shared/lib/desk-format';
import { formatNumber } from '@shared/lib/utils';
import { Stat } from '@shared/components/prodesk/page';
import type { Count, Splits } from '@shared/components/prodesk/stats';
import { change, share } from '../format';

/** Everything the server counts about a stretch of clicks. */
export interface ClickStats extends Splits {
  days: number;
  scans: number;
  uniqueVisitors: number;
  previous: { clicks: number; scans: number; unique: number };
  botCount: number;
  series: { day: string; clicks: number; scans: number; unique: number }[];
  byDevice: Count[];
  byCountry: Count[];
  bySource: Count[];
}

/** Clicks, scans and people, each against the stretch before. Two more go in `children`. */
export function StatRow({ stats, withBots, children }: { stats: ClickStats; withBots?: boolean; children?: React.ReactNode }) {
  const clicks = change(stats.windowClicks, stats.previous.clicks);
  const people = change(stats.uniqueVisitors, stats.previous.unique);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        label={`Clicks · ${stats.days} days`}
        value={formatNumber(stats.windowClicks)}
        note={clicks ? `${clicks.text} vs the ${stats.days} before` : undefined}
        up={clicks?.up}
      />
      <Stat label="QR scans" value={formatNumber(stats.scans)} note={stats.windowClicks ? `${share(stats.scans, stats.windowClicks)} of clicks` : undefined} />
      <Stat
        label="Unique visitors"
        value={formatNumber(stats.uniqueVisitors)}
        note={people ? people.text : withBots ? 'Bots included' : stats.botCount ? `${plural(stats.botCount, 'bot')} left out` : 'Bots left out'}
        up={people?.up}
      />
      {children}
    </div>
  );
}
