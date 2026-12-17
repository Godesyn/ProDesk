import { useRef, type ReactNode } from 'react';
import {
  Bell,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  Inbox,
  LayoutGrid,
  Search,
  UserRound,
} from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS, type ProdeskAppId } from '@shared/components/prodesk/app-tile';
import { ProdeskLogo, ProdeskMark } from '@shared/components/prodesk/prodesk-logo';
import type { DeskApp } from '@server/modules/desk/apps';
import type { Brand, Vendor } from '../suite/data';
import { COMING_SOON, OPEN_APPS, isDeskApp } from './apps';
import { BrandSwitcher } from './brands';
import { RecordsPopover } from './records';
import { BrandTile, Chip, EYEBROW, Face, shortcut } from '@shared/components/prodesk/ui';
import { appState, type DeskHome } from './use-desk';

/** The list open beside the sidebar. */
export type SidebarMenu = 'brand' | 'records' | 'notifications' | null;

export interface SidebarProps {
  brand: Brand;
  brands: Brand[];
  me: Vendor;
  home: DeskHome | undefined;
  collapsed: boolean;
  onToggle: () => void;
  menu: SidebarMenu;
  onMenu: (menu: SidebarMenu) => void;
  /** What is on screen, so its row is marked: a page name or an app id. */
  at: string;
  onHome: () => void;
  onSearch: () => void;
  onDiscover: () => void;
  onSupport: () => void;
  onAccount: () => void;
  onNotificationSettings: () => void;
  onOpenRecord: (record: { app: string; path: string | null }) => void;
  onOpenApp: (app: DeskApp) => void;
  onAbout: (app: DeskApp) => void;
  onPickBrand: (id: string) => void;
  onAddBrand: () => void;
}

const ROW =
  'flex h-9 w-full items-center gap-2.5 rounded-[7px] px-2 text-left text-[12.5px] font-medium outline-none transition-colors hover:bg-[#e9ebeb] focus-visible:ring-2 focus-visible:ring-[#121414]';

function Row({
  icon,
  label,
  end,
  on,
  collapsed,
  onClick,
  className,
}: {
  icon: ReactNode;
  label: string;
  end?: ReactNode;
  on?: boolean;
  collapsed: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={cn(ROW, on && 'bg-white shadow-[0_0_0_1px_#e2e4e5] hover:bg-white', collapsed && 'justify-center px-0', className)}
    >
      {icon}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {end}
        </>
      )}
    </button>
  );
}

/** Two-line row for an app: its name and what it's for. */
function AppRow({
  id,
  dot,
  ...row
}: {
  id: ProdeskAppId;
  dot: 'green' | 'blue' | 'grey';
  on?: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const app = PRODESK_APPS[id];
  const label = `${app.name}, ${app.kind}`;
  return (
    <button
      type="button"
      onClick={row.onClick}
      aria-current={row.on ? 'page' : undefined}
      aria-label={row.collapsed ? label : undefined}
      title={row.collapsed ? label : undefined}
      className={cn(
        ROW,
        'h-10',
        row.on && 'bg-white shadow-[0_0_0_1px_#e2e4e5] hover:bg-white',
        row.collapsed && 'justify-center px-0',
      )}
    >
      <AppTile app={id} className={cn('h-6 w-6', dot === 'grey' && 'opacity-60')} />
      {!row.collapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] leading-4">{app.name}</span>
            <span className="block truncate text-[10.5px] font-normal leading-[13px] text-[#6c7272]">{app.kind}</span>
          </span>
          <span
            aria-hidden
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              dot === 'green' && 'bg-[#1fa463]',
              dot === 'blue' && 'bg-[#2873ff]',
              dot === 'grey' && 'bg-[#c3c8c9]',
            )}
          />
        </>
      )}
    </button>
  );
}

function Heading({ children, collapsed }: { children: ReactNode; collapsed: boolean }) {
  return collapsed ? (
    <hr className="mx-2 my-2.5 border-[#e2e4e5]" />
  ) : (
    <div className={cn(EYEBROW, 'flex h-7 items-center justify-between px-2 pt-1')}>{children}</div>
  );
}

const ICON = { className: 'h-4 w-4 shrink-0 text-[#4b4f4f]', strokeWidth: 1.75 };

export function DeskSidebar(p: SidebarProps) {
  const { collapsed, home, menu } = p;
  const aside = useRef<HTMLElement>(null);
  const close = () => p.onMenu(null);
  const toggle = (m: SidebarMenu) => () => p.onMenu(menu === m ? null : m);

  const added = OPEN_APPS.filter((a) => appState(home, a) === 'added');
  const offered = home ? OPEN_APPS.filter((a) => appState(home, a) === 'available') : [];
  const unread = home?.unread ?? 0;
  const role = home?.role ?? '';

  return (
    <aside
      ref={aside}
      className={cn(
        'sticky top-0 z-30 flex h-screen shrink-0 flex-col border-r border-[#e2e4e5] bg-[#f5f6f6]',
        collapsed ? 'w-16' : 'w-[212px]',
      )}
    >
      <div className={cn('flex h-14 shrink-0 items-center', collapsed ? 'justify-center' : 'justify-between pl-4 pr-2')}>
        <button type="button" onClick={p.onHome} aria-label="ProDesk home" className="rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
          {collapsed ? <ProdeskMark className="h-5 w-auto" /> : <ProdeskLogo className="h-[18px] w-auto" />}
        </button>
        {!collapsed && <CollapseButton {...p} />}
      </div>

      <div className="px-2">
        <button
          type="button"
          onClick={toggle('brand')}
          aria-haspopup="dialog"
          aria-expanded={menu === 'brand'}
          aria-label={`${p.brand.name}. Switch brand`}
          title={`Switch brand (${shortcut('B')})`}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-[9px] border border-[#e2e4e5] bg-white p-2 text-left outline-none hover:border-[#c3c8c9] focus-visible:ring-2 focus-visible:ring-[#121414]',
            collapsed && 'justify-center p-1.5',
          )}
        >
          <BrandTile brand={p.brand} />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold leading-4">{p.brand.name}</span>
                <span className="block text-[9px] uppercase leading-[13px] tracking-[0.08em] text-[#6c7272]">Active brand</span>
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#6c7272]" />
            </>
          )}
        </button>
        <button
          type="button"
          onClick={p.onSearch}
          aria-label="Search or jump to"
          className={cn(
            'mt-2 flex h-8 w-full items-center gap-2 rounded-[7px] border border-[#e2e4e5] bg-white px-2.5 text-[12px] text-[#6c7272] outline-none hover:border-[#c3c8c9] focus-visible:ring-2 focus-visible:ring-[#121414]',
            collapsed && 'justify-center px-0',
          )}
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">Search or jump to…</span>
              <kbd className="font-sans text-[10px]">{shortcut('K')}</kbd>
            </>
          )}
        </button>
      </div>

      <nav aria-label="ProDesk" className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <Row collapsed={collapsed} icon={<LayoutGrid {...ICON} />} label="Dashboard" on={p.at === 'home'} onClick={p.onHome} />
        <Row
          collapsed={collapsed}
          icon={<Inbox {...ICON} />}
          label="Records"
          on={menu === 'records' || p.at === 'records'}
          onClick={toggle('records')}
          end={unread > 0 && <span className="text-[11px] text-[#6c7272]">{unread > 99 ? '99+' : unread}</span>}
        />

        {added.length > 0 && (
          <>
            <Heading collapsed={collapsed}>Your apps</Heading>
            {added.map((id) => (
              <AppRow key={id} id={id} dot="green" on={p.at === id} collapsed={collapsed} onClick={() => p.onOpenApp(id)} />
            ))}
          </>
        )}

        <Heading collapsed={collapsed}>
          Discover apps
          {offered.length === 0 && <Chip>Soon</Chip>}
        </Heading>
        {[...offered, ...COMING_SOON].map((id) => (
          <AppRow
            key={id}
            id={id}
            dot={isDeskApp(id) ? 'blue' : 'grey'}
            collapsed={collapsed}
            onClick={() => (isDeskApp(id) ? p.onAbout(id) : p.onDiscover())}
          />
        ))}
        <Row
          collapsed={collapsed}
          icon={<span className="w-6 text-center text-[13px] leading-none text-[#4b4f4f]">···</span>}
          label="All apps and tools"
          on={p.at === 'apps'}
          onClick={p.onDiscover}
        />
      </nav>

      <div className="shrink-0 border-t border-[#e2e4e5] p-2">
        <Row
          collapsed={collapsed}
          icon={
            <span className="relative">
              <Bell {...ICON} />
              {(home?.attention ?? 0) > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#f5f6f6] bg-[#e5372a]" />
              )}
            </span>
          }
          label="Notifications"
          on={menu === 'notifications'}
          onClick={toggle('notifications')}
          end={(home?.attention ?? 0) > 0 && <span className="sr-only">{home!.attention} need attention</span>}
        />
        <Row collapsed={collapsed} icon={<UserRound {...ICON} />} label="Help & support" on={p.at === 'support'} onClick={p.onSupport} />
        {collapsed && <CollapseButton {...p} />}
        <button
          type="button"
          onClick={p.onAccount}
          aria-label="Your account"
          className={cn(
            'mt-1.5 flex w-full items-center gap-2.5 rounded-[9px] border border-[#e2e4e5] bg-white p-2 text-left outline-none hover:border-[#c3c8c9] focus-visible:ring-2 focus-visible:ring-[#121414]',
            collapsed && 'justify-center p-1.5',
          )}
        >
          <Face src={p.me.profileUrl} initials={p.me.initials} className="h-7 w-7" />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold leading-4">{p.me.name}</span>
                <span className="block text-[10.5px] leading-[13px] text-[#6c7272]">{role}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#6c7272]" />
            </>
          )}
        </button>
      </div>

      {menu === 'brand' && (
        <BrandSwitcher
          anchor={aside}
          brands={p.brands}
          activeId={p.brand.id}
          onPick={(id) => {
            close();
            p.onPickBrand(id);
          }}
          onAdd={() => {
            close();
            p.onAddBrand();
          }}
          onClose={close}
        />
      )}
      {(menu === 'records' || menu === 'notifications') && (
        <RecordsPopover
          key={menu}
          anchor={aside}
          brandId={p.brand.id}
          attentionOnly={menu === 'notifications'}
          onOpen={(r) => {
            close();
            p.onOpenRecord(r);
          }}
          onSettings={() => {
            close();
            p.onNotificationSettings();
          }}
          onClose={close}
        />
      )}
    </aside>
  );
}

function CollapseButton({ collapsed, onToggle }: Pick<SidebarProps, 'collapsed' | 'onToggle'>) {
  const Icon = collapsed ? ChevronsRight : ChevronsLeft;
  const label = collapsed ? 'Open the menu' : 'Fold the menu';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className={cn(
        'grid h-8 place-items-center rounded-[6px] text-[#6c7272] outline-none hover:bg-[#e9ebeb] focus-visible:ring-2 focus-visible:ring-[#121414]',
        collapsed ? 'w-full' : 'w-8',
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
