import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Plus } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { appRole, deskRole } from '@server/modules/desk/roles';
import type { Brand } from '../suite/data';
import { BrandTile, EYEBROW, useDismiss } from '@shared/components/prodesk/ui';

/** The brands this person is in, with their role in each. */
export function BrandList({
  brands,
  activeId,
  onPick,
  onAdd,
}: {
  brands: Brand[];
  activeId: string;
  onPick: (id: string) => void;
  onAdd: () => void;
}) {
  const trpc = useTRPC();
  const { data: mine = [] } = useQuery(trpc.brands.mine.queryOptions());
  const [q, setQ] = useState('');
  const shown = brands.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()));

  const about = (id: string) => {
    const row = mine.find((b) => b.id === id);
    if (!row) return '';
    const apps = row.deskApps.filter((a) => appRole(a, row)).map((a) => PRODESK_APPS[a].name).join(', ') || 'no apps yet';
    return `${deskRole(row)} · ${apps}`;
  };

  return (
    <div className="p-2">
      <p className={cn(EYEBROW, 'px-2 pb-1.5 pt-1')}>Your brands</p>
      {brands.length > 8 && (
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a brand"
          aria-label="Find a brand"
          className="mb-1.5 h-9 w-full rounded-[6px] border border-[#e2e4e5] px-2.5 text-[16px] outline-none focus:border-[#8a8f8f] md:text-[13px]"
        />
      )}
      <ul className="max-h-[46dvh] overflow-y-auto">
        {shown.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => onPick(b.id)}
              aria-current={b.id === activeId || undefined}
              className={cn(
                'flex min-h-12 w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left outline-none hover:bg-[#f2f4f4] focus-visible:ring-2 focus-visible:ring-[#121414]',
                b.id === activeId && 'bg-[#f2f4f4]',
              )}
            >
              <BrandTile brand={b} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{b.name}</span>
                <span className="block truncate text-[11.5px] text-[#6c7272]">{about(b.id)}</span>
              </span>
              {b.id === activeId && <Check className="h-4 w-4 shrink-0 text-[#117a46]" strokeWidth={2.5} />}
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-4 text-[12.5px] text-[#6c7272]">No brand called “{q}”.</li>}
      </ul>
      <button
        type="button"
        onClick={onAdd}
        className="mt-1 flex min-h-12 w-full items-center gap-2.5 rounded-[8px] border-t border-[#eceeee] px-2 py-2 text-left outline-none hover:bg-[#f2f4f4] focus-visible:ring-2 focus-visible:ring-[#121414]"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[7px] border border-dashed border-[#c3c8c9]">
          <Plus className="h-4 w-4" />
        </span>
        <span>
          <span className="block text-[13px] font-medium">Add a brand</span>
          <span className="block text-[11.5px] text-[#6c7272]">Each brand has its own apps, team and bill.</span>
        </span>
      </button>
    </div>
  );
}

/** The list beside the sidebar. */
export function BrandSwitcher({
  anchor,
  onClose,
  ...list
}: {
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
} & Parameters<typeof BrandList>[0]) {
  const box = useRef<HTMLDivElement>(null);
  useDismiss([box, anchor], onClose);
  useEffect(() => box.current?.querySelector<HTMLElement>('[aria-current]')?.focus(), []);
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Switch brand"
      className="absolute left-[calc(100%+8px)] top-14 z-40 w-[300px] rounded-[12px] border border-[#e2e4e5] bg-white shadow-[0_16px_44px_rgba(0,0,0,.14)]"
    >
      <BrandList {...list} />
    </div>
  );
}
