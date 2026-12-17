import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Redirect, useLocation, useSearch } from 'wouter';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import type { SuiteMessage } from '@shared/lib/embed';
import { signOut } from '@shared/auth/auth-context';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { DeskLoading } from '@shared/auth/desk/layout';
import { UnknownRouteRedirect } from '@shared/components/unknown-route-redirect';
import { DeskSetup } from '@shared/pages/desk/desk-setup';
import type { DeskApp } from '@server/modules/desk/apps';
import { APPS, CROSS_APP_HOSTS, type Brand } from '../suite/data';
import { useSuiteContext, type SuiteContext } from '../suite/live';
import { useDashboardRealtime } from '../suite/realtime';
import { useIsMobile, useMediaQuery } from '../suite/ui';
import { AboutApp } from './about-app';
import { AppWindow, suiteIdFor, type OpenWindow } from './app-window';
import { isDeskApp } from './apps';
import { BrandList } from './brands';
import { Discover } from './discover';
import { Home } from './home';
import { PhoneHeader, PhoneTabs, type PhoneTab } from './phone';
import { movedTo, placeAt, windowPath, type Page, type Place } from './places';
import { RecordsPage } from './records';
import { SearchWindow } from './search';
import type { SettingsTab } from './settings-tabs';
import { DeskSidebar, type SidebarMenu } from './sidebar';
import { Strategist, type StrategistAs } from './strategist';
import { SupportPage, ToolPage } from './tool-page';
import { AddBrandModal } from '@shared/components/prodesk/add-brand';
import { Btn, DESK_FONT, Modal, shortcut } from '@shared/components/prodesk/ui';
import { appState, useAddApp, useDeskHome } from './use-desk';

const AccountPage = lazy(() => import('./account').then((m) => ({ default: m.AccountPage })));
const Settings = lazy(() => import('./settings').then((m) => ({ default: m.Settings })));

/** Everything a signed-in person sees: first the checks, then the desk itself. */
export function Desk() {
  const ctx = useSuiteContext();
  const [location, navigate] = useLocation();
  const [settingUp, setSettingUp] = useState(false);
  useDashboardRealtime();

  const moved = movedTo(location);
  if (moved) return <Redirect to={moved + window.location.search} replace />;
  const place = placeAt(location);
  if (!place) return <UnknownRouteRedirect />;

  // No brand yet (right after sign-up, or an account that never made one): name
  // it, see the prices, then land here. `settingUp` is checked first because the
  // brand already exists while the prices are on screen. Someone invited to
  // another brand can join it from the same screen.
  if (settingUp || (!ctx.loading && !ctx.activeBrand)) {
    return (
      <DeskSetup
        onBrandCreated={() => setSettingUp(true)}
        onDone={() => {
          setSettingUp(false);
          navigate('/');
        }}
      />
    );
  }
  if (!ctx.activeBrand) return <DeskLoading />;
  return <Shell ctx={ctx} activeBrand={ctx.activeBrand} place={place} />;
}

const isPage = (place: Place): place is Page => place.page !== 'window' && place.page !== 'settings';

/** Settings and app windows sit over a page; remember which, and where to go back to. */
function useUnderneath(place: Place, location: string) {
  const [page, setPage] = useState<{ place: Page; path: string }>({ place: { page: 'home' }, path: '/' });
  const [base, setBase] = useState<{ place: Page | Extract<Place, { page: 'window' }>; path: string }>(page);
  const onPage = isPage(place);
  useEffect(() => {
    if (isPage(place)) setPage({ place, path: location });
    if (place.page !== 'settings') setBase({ place, path: location });
    // `place` is derived from the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location]);
  return {
    page: onPage ? { place, path: location } : page,
    base: place.page === 'settings' ? base : { place, path: location },
  };
}

/** Is the Strategist pinned beside the page? Follows the person across devices. */
function usePinned(saved: boolean | undefined) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const KEY = 'pd.strategist.open';
  // The browser's copy decides the first paint, before the account has loaded.
  const [pinned, setPinned] = useState(() => localStorage.getItem(KEY) !== '0');
  useEffect(() => {
    if (saved !== undefined) setPinned(saved);
  }, [saved]);
  const { mutate } = useMutation({
    ...trpc.users.updateUiPreference.mutationOptions(),
    onSuccess: () => qc.invalidateQueries({ queryKey: trpc.auth.me.queryKey() }),
  });
  const change = useCallback(
    (next: boolean) => {
      setPinned(next);
      localStorage.setItem(KEY, next ? '1' : '0');
      mutate({ key: 'strategistPanelOpen', value: next });
    },
    [mutate],
  );
  return [pinned, change] as const;
}

const SIDEBAR_KEY = 'pd.sidebar.small';

function Shell({ ctx, activeBrand, place }: { ctx: SuiteContext; activeBrand: Brand; place: Place }) {
  const [location, navigate] = useLocation();
  const isMobile = useIsMobile();
  const isWide = useMediaQuery('(min-width: 1200px)');
  const under = useUnderneath(place, location);

  /* ── Brand ── */
  // Show the picked brand at once; the server catches up a moment later.
  const [picked, setPicked] = useState<string | null>(null);
  const switching = picked !== null;
  const brand = (switching && ctx.brands.find((b) => b.id === picked)) || activeBrand;
  const desk = useDeskHome(brand.id);
  const home = desk.data;

  /* ── What is open over the page ── */
  const [menu, setMenu] = useState<SidebarMenu>(null);
  const [searching, setSearching] = useState(false);
  const [addingBrand, setAddingBrand] = useState(false);
  const [about, setAbout] = useState<DeskApp | null>(null);
  const [inviting, setInviting] = useState(false);
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [small, setSmall] = useState(() => (localStorage.getItem(SIDEBAR_KEY) ?? (innerWidth < 1100 ? '1' : '0')) === '1');

  const pickBrand = (id: string) => {
    setMenu(null);
    setPicked(id);
    // Each app window belongs to the brand it was opened in.
    setWindows(() => []);
    setQuestion(null);
    navigate('/');
    ctx
      .setActiveBrand(id)
      .catch((e) => toastError(e))
      // From here the server's answer is the truth, unless another was picked meanwhile.
      .finally(() => setPicked((p) => (p === id ? null : p)));
  };

  /* ── App windows ── */
  const { windows, setWindows } = useWindows({ place, brandId: brand.id, home, switching, onRefused: setAbout });
  const shown = under.base.place.page === 'window' ? under.base.place.id : null;
  const openApp = (app: DeskApp, path = '/') => {
    setAbout(null);
    setMenu(null);
    navigate(path === '/' ? `/${app}` : `/${app}${path}`);
  };
  const putAway = () => navigate(under.page.path);
  // The page each app is on, as it tells us, for the Strategist.
  const [appPaths, setAppPaths] = useState<Record<string, string>>({});
  const onAppMessage = (id: string, message: Partial<SuiteMessage>) => {
    if (message.action === 'at') {
      const path = message.path;
      if (typeof path === 'string' && path.startsWith('/')) setAppPaths((all) => (all[id] === path ? all : { ...all, [id]: path }));
      return;
    }
    if (message.action === 'signout') return void signOut();
    if (message.action !== 'close') return;
    // What they did in there can change the desk: new codes, or the app taken off the brand.
    void desk.refetch();
    const to = message.path;
    const inside = typeof to === 'string' && to.startsWith('/') && !to.startsWith('//') && to !== '/';
    if (inside) navigate(to);
    else if (shown === id) putAway();
  };

  /* ── Strategist ── */
  const prefs = ctx.user?.uiPreferences as { strategistPanelOpen?: boolean } | undefined;
  const [pinned, setPinned] = usePinned(prefs?.strategistPanelOpen);
  const [loose, setLoose] = useState<'pill' | 'window'>('pill');
  const [question, setQuestion] = useState<string | null>(null);
  // Growth strategy is the same conversation, and it can only be on screen once.
  const strategyOpen = under.base.place.page === 'tool' && under.base.place.tool === 'strategy';
  // Beside an app only where the app keeps its full layout (768 wide) next to the panel.
  const roomBesideApp = useMediaQuery(small ? '(min-width: 1190px)' : '(min-width: 1340px)');
  const canPin = isWide && (!shown || roomBesideApp);
  const strategistPlace = shown && isDeskApp(shown) ? { app: shown, path: appPaths[shown] ?? '/' } : null;
  const strategist: StrategistAs = isMobile ? 'sheet' : canPin && pinned ? 'panel' : loose;
  const changeStrategist = (as: StrategistAs) => {
    if (canPin) setPinned(as === 'panel');
    setLoose(as === 'window' ? 'window' : 'pill');
  };
  const openStrategist = () => {
    if (strategist !== 'panel') setLoose('window');
  };
  const ask = (q: string) => {
    if (strategyOpen) navigate('/');
    setQuestion(q);
    openStrategist();
  };

  /* ── Going places ── */
  const openTool = (id: string) => navigate(`/app/${id}`);
  const openSettings = (tab: SettingsTab, invite = false) => {
    setInviting(invite);
    setMenu(null);
    navigate(`/settings/${tab}`);
  };
  const openRecord = (r: { app: string; path: string | null }) => {
    setMenu(null);
    if (isDeskApp(r.app)) openApp(r.app, r.path ?? '/');
    else if (r.path) navigate(r.path);
  };
  const go = (path: string) => () => {
    setMenu(null);
    navigate(path);
  };

  useShortcuts({
    k: () => setSearching((s) => !s),
    b: () => setMenu((m) => (m === 'brand' ? null : 'brand')),
    l: () => openApp('addey', '/new'),
    j: () => {
      if (!strategyOpen) changeStrategist(strategist === 'pill' ? 'window' : 'pill');
    },
    ',': () => openSettings('team'),
  });

  /* ── The page itself ── */
  const at = under.page.place;
  const pageBody = (() => {
    if (at.page === 'support') return <SupportPage brand={brand} isMobile={isMobile} />;
    if (at.page === 'tool') {
      return (
        <ToolPage key={brand.id} id={at.tool} brand={brand} isMobile={isMobile} onOpenTool={openTool} onBilling={() => openSettings('billing')} />
      );
    }
    if (at.page === 'account') {
      return <AccountPage me={ctx.vendor} isMobile={isMobile} onSettings={(tab) => openSettings(tab)} onSupport={go('/support')} />;
    }
    if (at.page === 'records') {
      return (
        <RecordsPage
          brandId={brand.id}
          attentionOnly={attentionOnly}
          onToggleAttention={() => setAttentionOnly((a) => !a)}
          onOpen={openRecord}
        />
      );
    }
    if (!home) return desk.isError ? <HomeFailed onRetry={() => void desk.refetch()} /> : <HomeLoading />;
    if (at.page === 'apps') {
      return <Discover home={home} email={ctx.vendor.email} onOpenApp={(a) => openApp(a)} onAbout={setAbout} onOpenTool={openTool} />;
    }
    return (
      <Home
        brand={brand}
        home={home}
        firstName={ctx.user?.firstName ?? null}
        isMobile={isMobile}
        onOpenApp={openApp}
        onAbout={setAbout}
        onTeam={() => openSettings('team', true)}
        onDiscover={go('/apps')}
        onStrategist={openStrategist}
        onOpenTool={openTool}
      />
    );
  })();

  const settings = place.page === 'settings' && home && (
    <Settings
      key={brand.id}
      tab={place.tab}
      brand={brand}
      home={home}
      inviting={inviting}
      isMobile={isMobile}
      onTab={(tab) => openSettings(tab)}
      onClose={() => navigate(under.base.path)}
      onDiscover={go('/apps')}
      onOpenTool={openTool}
    />
  );

  const appWindows = windows.map((w) => (
    <AppWindow
      key={w.id}
      window={w}
      brand={brand}
      shown={shown === w.id}
      isMobile={isMobile}
      onMinimise={putAway}
      onClose={() => {
        putAway();
        setWindows((all) => all.filter((x) => x.id !== w.id));
      }}
      onSwitch={(id) => openApp(id)}
      onMessage={(m) => onAppMessage(w.id, m)}
    />
  ));

  const over = (
    <>
      {searching && (
        <SearchWindow
          brand={brand}
          canManage={home?.canManage ?? false}
          onClose={() => setSearching(false)}
          onAsk={ask}
          onOpenApp={openApp}
          onOpenTool={openTool}
          onNewLink={() => openApp('addey', '/new')}
          onSwitchBrand={() => setMenu('brand')}
          onInvite={() => openSettings('team', true)}
          onSettings={() => openSettings('team')}
          onBilling={() => openSettings('billing')}
          onDiscover={go('/apps')}
        />
      )}
      {addingBrand && (
        <AddBrandModal
          hint={`switch with ${shortcut('B')}`}
          onClose={() => setAddingBrand(false)}
          onCreated={(id) => {
            setAddingBrand(false);
            pickBrand(id);
          }}
        />
      )}
      {about && (
        <AboutApp
          app={about}
          canAdd={home?.canManage ?? false}
          state={appState(home, about)}
          onOpen={() => openApp(about)}
          onClose={() => setAbout(null)}
        />
      )}
    </>
  );

  const chat = !strategyOpen && (!isMobile || loose === 'window') && (
    <Strategist
      brand={brand}
      as={strategist}
      question={question}
      onAsked={() => setQuestion(null)}
      onChange={changeStrategist}
      canPin={canPin}
      place={strategistPlace}
    />
  );

  if (isMobile) {
    const inSettings = place.page === 'settings';
    const tabs: PhoneTab[] = ['home', 'apps', 'records', 'account'];
    return (
      <div className="min-h-dvh bg-[#f5f6f6] text-[#121414]" style={{ fontFamily: DESK_FONT }}>
        <div hidden={!!shown}>
          <PhoneHeader
            brand={brand}
            attention={home?.attention ?? 0}
            onBrands={() => setMenu('brand')}
            onSearch={() => setSearching(true)}
            onAttention={() => {
              setAttentionOnly(true);
              navigate('/records');
            }}
          />
          <main className="pb-[calc(72px+env(safe-area-inset-bottom))]">
            <Suspense fallback={<HomeLoading />}>{inSettings ? settings || <HomeLoading /> : pageBody}</Suspense>
          </main>
        </div>
        {appWindows}
        <PhoneTabs
          at={shown ? 'apps' : inSettings ? 'account' : (tabs.find((t) => t === at.page) ?? null)}
          onGo={(tab) => {
            setAttentionOnly(false);
            navigate(tab === 'home' ? '/' : `/${tab}`);
            scrollTo(0, 0);
          }}
          onStrategist={openStrategist}
        />
        {menu === 'brand' && (
          <Modal title="Switch brand" onClose={() => setMenu(null)}>
            <BrandList
              brands={ctx.brands}
              activeId={brand.id}
              onPick={pickBrand}
              onAdd={() => {
                setMenu(null);
                setAddingBrand(true);
              }}
            />
          </Modal>
        )}
        {chat}
        {over}
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#f5f6f6] text-[#121414]" style={{ fontFamily: DESK_FONT }}>
      <DeskSidebar
        brand={brand}
        brands={ctx.brands}
        me={ctx.vendor}
        home={home}
        collapsed={small}
        onToggle={() => {
          localStorage.setItem(SIDEBAR_KEY, small ? '0' : '1');
          setSmall(!small);
        }}
        menu={menu}
        onMenu={setMenu}
        at={shown ?? at.page}
        onHome={go('/')}
        onSearch={() => setSearching(true)}
        onDiscover={go('/apps')}
        onSupport={go('/support')}
        onAccount={go('/account')}
        onNotificationSettings={go('/account')}
        onOpenRecord={openRecord}
        onOpenApp={(a) => openApp(a)}
        onAbout={setAbout}
        onPickBrand={pickBrand}
        onAddBrand={() => setAddingBrand(true)}
      />
      <div className="relative min-w-0 flex-1">
        <main hidden={!!shown} className="h-full overflow-y-auto">
          <Suspense fallback={<HomeLoading />}>{pageBody}</Suspense>
        </main>
        {appWindows}
      </div>
      {chat}
      <Suspense fallback={null}>{settings}</Suspense>
      {over}
    </div>
  );
}

/**
 * The app windows. An address such as /addey/campaigns/12 opens Addey at that
 * page; the address then settles on /addey, because from there on the app moves
 * around on its own. What follows a "?" goes along: it's how an app knows that
 * someone is back from paying.
 */
function useWindows({
  place,
  brandId,
  home,
  switching,
  onRefused,
}: {
  place: Place;
  brandId: string;
  home: ReturnType<typeof useDeskHome>['data'];
  switching: boolean;
  onRefused: (app: DeskApp) => void;
}) {
  const [, navigate] = useLocation();
  const query = useSearch();
  const [windows, draw] = useState<OpenWindow[]>([]);
  // Opening a window changes the address in the same breath, and React shows the new
  // address first. What's open has to be known by then, or it would open again at its start.
  const open = useRef(windows);
  const setWindows = useCallback((change: (all: OpenWindow[]) => OpenWindow[]) => {
    open.current = change(open.current);
    draw(open.current);
  }, []);
  const { mutate: addApp } = useAddApp(brandId);
  const openCrossApp = useCrossAppOpen();
  const want = place.page === 'window' ? place : null;
  const ready = !switching && (!!home || (want !== null && !isDeskApp(want.id)));

  useEffect(() => {
    if (!want || !ready) return;
    const { id, path } = want;
    if (isDeskApp(id)) {
      const state = appState(home, id);
      if (state === 'no-access' || (state === 'available' && !home?.canManage)) {
        onRefused(id);
        navigate('/', { replace: true });
        return;
      }
      if (state === 'available') addApp({ brandId, app: id });
    }
    const elsewhere = path !== '/' || !!query;
    if (elsewhere || !open.current.some((w) => w.id === id)) {
      const suite = APPS.find((a) => a.id === suiteIdFor(id))!;
      // Keep each window's place in the list: moving a frame in the page reloads it.
      setWindows((all) =>
        all.some((w) => w.id === id) ? all.map((w) => (w.id === id ? { ...w, url: null } : w)) : [...all, { id, suite, url: null }],
      );
      void openCrossApp(CROSS_APP_HOSTS[suite.id], query ? `${path}?${query}` : path, { urlOnly: true }).then((url) =>
        setWindows((all) => all.map((w) => (w.id === id ? { ...w, url } : w))),
      );
    }
    if (elsewhere) navigate(windowPath(id), { replace: true });
    // Only a new address, or the brand being ready, opens something.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want?.id, want?.path, query, ready]);

  // An app that was taken off the brand has nothing to come back to.
  const wanted = want?.id;
  useEffect(() => {
    if (!home) return;
    const stays = (w: OpenWindow) => !isDeskApp(w.id) || w.id === wanted || appState(home, w.id) === 'added';
    setWindows((all) => (all.every(stays) ? all : all.filter(stays)));
  }, [home, wanted, setWindows]);

  return { windows, setWindows };
}

/** ⌘ or Ctrl with one key. Left alone while someone is formatting text (⌘B is bold there). */
function useShortcuts(keys: Record<string, () => void>) {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.repeat) return;
      const run = latest.current[e.key.toLowerCase()];
      if (!run || (e.target as HTMLElement | null)?.isContentEditable) return;
      e.preventDefault();
      run();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

function HomeLoading() {
  const block = 'animate-pulse rounded-[12px] bg-[#e9ebeb]';
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 p-4 lg:p-6">
      <div className={`${block} h-[120px]`} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_272px]">
        <div className={`${block} h-[320px]`} />
        <div className={`${block} h-[320px] max-xl:hidden`} />
      </div>
    </div>
  );
}

function HomeFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6 text-center">
      <div>
        <p className="text-[15px] font-semibold">We couldn’t load your desk</p>
        <p className="mt-1 text-[13px] text-[#6c7272]">Your live codes and signatures are still working.</p>
        <Btn className="mt-4" onClick={onRetry}>
          Try again
        </Btn>
      </div>
    </div>
  );
}
