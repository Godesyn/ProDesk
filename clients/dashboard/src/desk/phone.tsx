import type { ReactNode } from 'react';
import { Bell, ChevronsUpDown, Home, Inbox, LayoutGrid, Search, UserRound } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import type { Brand } from '../suite/data';
import { BrandTile, IconBtn, Orb } from '@shared/components/prodesk/ui';

/** Which brand you're in, search, and what needs you. */
export function PhoneHeader({
  brand,
  attention,
  onBrands,
  onSearch,
  onAttention,
}: {
  brand: Brand;
  attention: number;
  onBrands: () => void;
  onSearch: () => void;
  onAttention: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-[#e2e4e5] bg-[#f5f6f6]/95 px-3 backdrop-blur">
      <button
        type="button"
        onClick={onBrands}
        aria-haspopup="dialog"
        aria-label={`${brand.name}. Switch brand`}
        className="mr-auto flex h-10 min-w-0 items-center gap-2 rounded-full border border-[#e2e4e5] bg-white pl-1.5 pr-3 outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
      >
        <BrandTile brand={brand} className="h-7 w-7 rounded-full" />
        <span className="truncate text-[13.5px] font-semibold">{brand.name}</span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#6c7272]" />
      </button>
      <IconBtn label="Search" onClick={onSearch} className="h-10 w-10">
        <Search className="h-5 w-5" strokeWidth={1.75} />
      </IconBtn>
      <IconBtn label={attention ? `Notifications, ${attention} need you` : 'Notifications'} onClick={onAttention} className="relative h-10 w-10">
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        {attention > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full border border-[#f5f6f6] bg-[#e5372a]" />}
      </IconBtn>
    </header>
  );
}

export type PhoneTab = 'home' | 'apps' | 'records' | 'account';

export function PhoneTabs({ at, onGo, onStrategist }: { at: PhoneTab | null; onGo: (tab: PhoneTab) => void; onStrategist: () => void }) {
  const tab = (id: PhoneTab, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => onGo(id)}
      aria-current={at === id ? 'page' : undefined}
      className={cn(
        'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]',
        at === id ? 'text-[#121414]' : 'text-[#6c7272]',
      )}
    >
      {icon}
      {label}
    </button>
  );
  const icon = 'h-5 w-5';
  return (
    <nav aria-label="ProDesk" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[#e2e4e5] bg-white pb-[env(safe-area-inset-bottom)]">
      {tab('home', 'Home', <Home className={icon} strokeWidth={at === 'home' ? 2.25 : 1.75} />)}
      {tab('apps', 'Apps', <LayoutGrid className={icon} strokeWidth={at === 'apps' ? 2.25 : 1.75} />)}
      <div className="flex flex-1 justify-center">
        <button
          type="button"
          onClick={onStrategist}
          aria-label="Ask the Strategist"
          className="-mt-4 h-14 w-14 rounded-full border-4 border-white outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
        >
          <Orb className="h-full w-full" />
        </button>
      </div>
      {tab('records', 'Records', <Inbox className={icon} strokeWidth={at === 'records' ? 2.25 : 1.75} />)}
      {tab('account', 'Profile', <UserRound className={icon} strokeWidth={at === 'account' ? 2.25 : 1.75} />)}
    </nav>
  );
}
