import { codeState, isDown, parkedDaysLeft } from '@server/modules/short-links/code-state';
import { Chip } from '@shared/components/prodesk/ui';
import { plural } from '../format';

interface Code {
  isActive: boolean;
  firstLiveAt: Date | string | null;
  disabledAt: Date | string | null;
  createdAt: Date | string;
  failedChecks: number;
}

export const Dot = () => <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />;

/** Where a code is in its life, in one word or two. */
export function CodeChip({ code }: { code: Code }) {
  if (isDown(code)) {
    return (
      <Chip tone="red">
        <Dot /> Page is down
      </Chip>
    );
  }
  switch (codeState(code)) {
    case 'live':
      return (
        <Chip tone="green">
          <Dot /> Live
        </Chip>
      );
    case 'draft':
      return (
        <Chip>
          <Dot /> Draft · off
        </Chip>
      );
    case 'parked': {
      const days = parkedDaysLeft(code)!;
      return (
        <Chip tone="amber">
          <Dot /> Parked · deletes {days ? `in ${plural(days, 'day')}` : 'today'}
        </Chip>
      );
    }
  }
}
