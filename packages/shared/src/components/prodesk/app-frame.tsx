/**
 * What stands around every screen of an app: the menu on the left on a computer,
 * the row of buttons at the top on a phone. Inside ProDesk its window draws the
 * rest. Each app's index.css gives the menu its colours with `--nav…`.
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { ChevronsUpDown, WifiOff, type LucideIcon } from '../icons';
import type { DeskApp } from '@server/modules/desk/apps';
import { IS_EMBEDDED } from '../../lib/embed';
import { cn } from '../../lib/utils';
import { AppTile, PRODESK_APPS } from './app-tile';
import { BrandMenu } from './brand-menu';
import { EYEBROW } from './ui';

export interface FrameItem {
  path: string;
  label: string;
  /** Left out where the Figma screen shows the words alone (Addey). */
  icon?: LucideIcon;
  /** Other screens that belong under it: "/new" under "/". */
  also?: string[];
}

interface FrameProps {
  app: DeskApp;
  brand: { id: string; name: string };
  brands: { id: string; businessName: string }[];
  groups: { label: string; items: FrameItem[] }[];
  /** The phone's buttons. */
  pills: { path: string; label: string; also?: string[] }[];
  /** At the bottom of the menu: what's in use and what it costs. */
  foot?: ReactNode;
  children: ReactNode;
}

/** Is `at` the screen at `path`, or one below it? */
const under = (at: string, path: string) => at === path || (path !== '/' && at.startsWith(`${path}/`));
const isAt = (at: string, item: { path: string; also?: string[] }) => [item.path, ...(item.also ?? [])].some((p) => under(at, p));

export function AppFrame(props: FrameProps) {
  const [at] = useLocation();
  const page = useRef<HTMLDivElement>(null);
  // A new screen starts at its top: this box scrolls on a computer, the window on a phone.
  useEffect(() => {
    page.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [at]);
  return (
    <div className="min-h-dvh bg-white text-[#121414] md:grid md:h-dvh md:grid-cols-[176px_minmax(0,1fr)]">
      <SideNav {...props} at={at} />
      <div ref={page} className="relative [scrollbar-gutter:stable] md:overflow-y-auto">
        <Offline />
        {!IS_EMBEDDED && <PhoneHeader {...props} />}
        <PhonePills {...props} at={at} />
        {/* Room at the top for ProDesk's window buttons, and at the bottom for what floats over the page. */}
        <main className={cn('mx-auto max-w-[1180px] px-4 pb-28 pt-5 md:px-8 md:pt-9', IS_EMBEDDED && 'md:pt-11')}>{props.children}</main>
      </div>
    </div>
  );
}

function SideNav({ app, brand, brands, groups, foot, at }: FrameProps & { at: string }) {
  const { name } = PRODESK_APPS[app];
  return (
    <nav aria-label={name} className="flex flex-col overflow-y-auto bg-[var(--nav)] px-3 pb-3 pt-4 max-md:hidden">
      <Link href="/" className="flex items-center gap-2.5 rounded-[8px] px-1 outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
        <AppTile app={app} className="h-10 w-10" />
        <span>
          <span className="block text-[15px] font-semibold leading-5">{name}</span>
          <span className="block text-[11.5px] leading-4 text-[var(--nav-soft)]">by ProDesk</span>
        </span>
      </Link>
      {!IS_EMBEDDED && (
        <Brands app={app} brand={brand} brands={brands}>
          <button
            type="button"
            className="mt-3 flex h-9 w-full items-center gap-1.5 rounded-[8px] border border-[var(--nav-edge)] bg-white px-2.5 text-left text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
          >
            <span className="min-w-0 flex-1 truncate">{brand.name}</span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--nav-soft)]" aria-hidden />
          </button>
        </Brands>
      )}
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <div key={g.label} className="mt-5">
              <p className={cn(EYEBROW, 'px-2.5 pb-1 text-[var(--nav-soft)]')}>{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((item) => {
                  const on = isAt(at, item);
                  return (
                    <li key={item.path}>
                      <Link
                        href={item.path}
                        aria-current={on ? 'page' : undefined}
                        className={cn(
                          'flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#121414]',
                          on ? 'bg-white font-semibold shadow-[0_1px_3px_rgba(16,40,52,.1)]' : 'text-[var(--nav-text)] hover:bg-white/60',
                        )}
                      >
                        {item.icon && (
                          <item.icon className={cn('h-4 w-4 shrink-0', on && 'text-[var(--app-line)]')} strokeWidth={1.9} aria-hidden />
                        )}
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ),
      )}
      {foot && <div className="mt-auto pt-5">{foot}</div>}
    </nav>
  );
}

/** The white card the numbers at the bottom of the menu sit in. */
export const FrameCard = ({ children }: { children: ReactNode }) => (
  <div className="rounded-[10px] bg-white px-3 py-2.5 text-[11.5px] leading-[18px] text-[var(--nav-text)] shadow-[0_1px_3px_rgba(16,40,52,.08)]">
    {children}
  </div>
);

/** Its last line: the total. */
export const FrameCardTotal = ({ children }: { children: ReactNode }) => (
  <p className="mt-1.5 flex justify-between gap-2 border-t border-[var(--nav-edge)] pt-1.5 font-semibold text-[#121414]">{children}</p>
);

/** ProDesk draws this bar itself when the app is open inside it. */
function PhoneHeader({ app, brand, brands }: FrameProps) {
  return (
    <header className="flex h-14 items-center gap-2.5 bg-[#f5f6f6] px-4 md:hidden">
      <AppTile app={app} className="h-8 w-8" />
      <Brands app={app} brand={brand} brands={brands}>
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[8px] text-left outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold leading-[18px]">{PRODESK_APPS[app].name}</span>
            <span className="flex text-[11.5px] leading-4 text-[#6c7272]">
              in&nbsp;<span className="min-w-0 flex-1 truncate">{brand.name}</span>
            </span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#6c7272]" aria-hidden />
        </button>
      </Brands>
    </header>
  );
}

function PhonePills({ app, pills, at }: FrameProps & { at: string }) {
  const row = useRef<HTMLElement>(null);
  // They all fit on most phones. On a narrow one the row scrolls, so bring the current one into sight.
  useEffect(() => {
    row.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [at]);
  return (
    <nav
      ref={row}
      aria-label={PRODESK_APPS[app].name}
      className="sticky top-0 z-20 flex gap-1 overflow-x-auto border-b border-[#eceeee] bg-white px-4 py-2 [scrollbar-width:none] md:hidden"
    >
      {pills.map((pill) => {
        const on = isAt(at, pill);
        return (
          <Link
            key={pill.path}
            href={pill.path}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'flex h-10 shrink-0 grow items-center justify-center rounded-full px-2.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414]',
              on ? 'bg-[var(--nav-pill)] text-[var(--nav-pill-text)]' : 'bg-[#f1f3f3] text-[#4b4f4f]',
            )}
          >
            {pill.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Only on the app's own address. */
function Brands({ app, brand, brands, children }: Pick<FrameProps, 'app' | 'brand' | 'brands'> & { children: ReactNode }) {
  const [, navigate] = useLocation();
  return (
    <BrandMenu app={app} brandId={brand.id} brands={brands} onSwitched={() => navigate('/')}>
      {children}
    </BrandMenu>
  );
}

const onlineChanges = (changed: () => void) => {
  addEventListener('online', changed);
  addEventListener('offline', changed);
  return () => {
    removeEventListener('online', changed);
    removeEventListener('offline', changed);
  };
};

function Offline() {
  const online = useSyncExternalStore(onlineChanges, () => navigator.onLine);
  if (online) return null;
  return (
    <p role="status" className="flex items-center justify-center gap-2 bg-[#eef0f0] px-4 py-2 text-[12.5px] text-[#4b4f4f]">
      <WifiOff className="h-3.5 w-3.5" aria-hidden /> Offline. Your changes are saved when you’re back.
    </p>
  );
}
