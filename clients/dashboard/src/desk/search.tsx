import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CreditCard, LayoutGrid, Link2, Repeat, Search, Settings, UserPlus, Wrench } from '@shared/components/icons';
import { useDebounced } from '@shared/hooks/use-debounced';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { redirectorHost } from '@shared/lib/origins';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import type { DeskApp } from '@server/modules/desk/apps';
import type { Brand } from '../suite/data';
import { EARLIER_TOOLS, OPEN_APPS } from './apps';
import { EYEBROW, Modal, Orb, shortcut } from '@shared/components/prodesk/ui';

export interface SearchActions {
  onAsk: (question: string) => void;
  onOpenApp: (app: DeskApp, path?: string) => void;
  onOpenTool: (id: string) => void;
  onNewLink: () => void;
  onSwitchBrand: () => void;
  onInvite: () => void;
  onSettings: () => void;
  onBilling: () => void;
  onDiscover: () => void;
}

interface Result {
  id: string;
  group: 'Ask Strategist' | 'In your apps' | 'Actions' | 'Tools';
  icon: ReactNode;
  title: string;
  note?: string;
  keys?: string;
  run: () => void;
}

const box = (icon: ReactNode) => (
  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px] bg-[#f0f2f2] text-[#4b4f4f]">{icon}</span>
);

export function SearchWindow({
  brand,
  canManage,
  onClose,
  ...go
}: SearchActions & { brand: Brand; canManage: boolean; onClose: () => void }) {
  const trpc = useTRPC();
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const q = text.trim();
  const late = useDebounced(q, 180);
  const { data, isFetching, isError } = useQuery({
    ...trpc.desk.search.queryOptions({ brandId: brand.id, q: late }),
    enabled: late.length > 0,
    placeholderData: keepPreviousData,
  });
  const found = q ? data : undefined;

  const results = useMemo<Result[]>(() => {
    const icon = 'h-3.5 w-3.5';
    const has = (...words: string[]) => !q || words.some((w) => w.toLowerCase().includes(q.toLowerCase()));
    const actions: Result[] = [
      { id: 'new-link', icon: box(<Link2 className={icon} />), title: 'Create a link in Addey', keys: shortcut('L'), run: go.onNewLink },
      { id: 'switch', icon: box(<Repeat className={icon} />), title: 'Switch brand', keys: shortcut('B'), run: go.onSwitchBrand },
      ...(canManage
        ? [
            { id: 'invite', icon: box(<UserPlus className={icon} />), title: 'Invite a teammate', run: go.onInvite },
            { id: 'billing', icon: box(<CreditCard className={icon} />), title: 'See billing', run: go.onBilling },
          ]
        : []),
      { id: 'settings', icon: box(<Settings className={icon} />), title: 'Open settings', keys: shortcut(','), run: go.onSettings },
      { id: 'apps', icon: box(<LayoutGrid className={icon} />), title: 'See every app', run: go.onDiscover },
    ].map((a) => ({ ...a, group: 'Actions' as const }));

    return [
      ...(q
        ? [
            {
              id: 'ask',
              group: 'Ask Strategist' as const,
              icon: <Orb className="h-7 w-7" />,
              title: `Ask Strategist: “${q}”`,
              note: `Answers from everything in ${brand.name}`,
              run: () => go.onAsk(q),
            },
          ]
        : []),
      ...OPEN_APPS.filter((id) => q && has(PRODESK_APPS[id].name, PRODESK_APPS[id].kind)).map((id) => ({
        id,
        group: 'In your apps' as const,
        icon: <AppTile app={id} className="h-7 w-7" />,
        title: PRODESK_APPS[id].name,
        note: PRODESK_APPS[id].kind,
        run: () => go.onOpenApp(id),
      })),
      ...(found?.codes ?? []).map((c) => ({
        id: c.id,
        group: 'In your apps' as const,
        icon: <AppTile app="addey" className="h-7 w-7" />,
        title: c.nickname || `/${c.slug}`,
        note: `Addey · ${c.kind === 'campaign' ? 'campaign' : 'link'} · ${
          c.isActive ? `${redirectorHost() ?? ''}/${c.slug}` : c.firstLiveAt ? 'Parked' : 'Draft'
        }`,
        run: () => go.onOpenApp('addey', c.kind === 'campaign' ? `/campaigns/${c.id}` : `/links/${c.id}`),
      })),
      ...(found?.people ?? []).map((m) => ({
        id: m.id,
        group: 'In your apps' as const,
        icon: <AppTile app="sigkitt" className="h-7 w-7" />,
        title: m.fullName,
        note: ['SigKitt', m.jobTitle].filter(Boolean).join(' · '),
        run: () => go.onOpenApp('sigkitt'),
      })),
      ...actions.filter((a) => has(a.title)),
      ...EARLIER_TOOLS.filter((t) => q && has(t.name, t.tag)).map((t) => ({
        id: t.id,
        group: 'Tools' as const,
        icon: box(<Wrench className={icon} />),
        title: t.name,
        note: t.tag,
        run: () => go.onOpenTool(t.id),
      })),
    ];
    // `go` is a fresh object each render; its functions only close over stable things.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, found, brand, canManage]);

  useEffect(() => setAt(0), [q]);
  useEffect(() => {
    document.getElementById(`search-${at}`)?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const choose = (r: Result | undefined) => {
    if (!r) return;
    onClose();
    r.run();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const by = e.key === 'ArrowDown' ? 1 : -1;
      setAt((i) => (results.length ? (i + by + results.length) % results.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(results[at]);
    }
  };

  return (
    <Modal title="Search" bare onClose={onClose} className="max-w-[560px] md:top-[12vh] md:translate-y-0 max-md:h-[88dvh]">
      <div className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-[#eceeee] bg-white px-4">
        <Search className={cn('h-4 w-4 shrink-0 text-[#6c7272]', isFetching && q && 'animate-pulse')} />
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder="Search or jump to…"
          role="combobox"
          aria-expanded
          aria-controls="search-results"
          aria-activedescendant={results.length ? `search-${at}` : undefined}
          aria-label="Search or jump to"
          maxLength={80}
          className="h-[52px] min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#9aa0a0] md:text-[14px]"
        />
        <button type="button" onClick={onClose} className="min-h-9 text-[13px] text-[#6c7272] md:hidden">
          Cancel
        </button>
      </div>
      <ul id="search-results" role="listbox" aria-label="Results" className="p-2 md:max-h-[52vh] md:overflow-y-auto">
        {results.map((r, i) => (
          <li key={`${r.group}-${r.id}`} role="presentation">
            {r.group !== results[i - 1]?.group && (
              <p className={cn(EYEBROW, 'px-2 pb-1 pt-2.5')} role="presentation">
                {r.group}
              </p>
            )}
            <div
              id={`search-${i}`}
              role="option"
              aria-selected={i === at}
              onClick={() => choose(r)}
              onPointerMove={() => setAt(i)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[7px] px-2 py-1.5', i === at && 'bg-[#f0f2f2]')}
            >
              {r.icon}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{r.title}</span>
                {r.note && <span className="block truncate text-[11.5px] text-[#6c7272]">{r.note}</span>}
              </span>
              {r.keys && <kbd className="hidden font-sans text-[11px] text-[#6c7272] md:block">{r.keys}</kbd>}
            </div>
          </li>
        ))}
      </ul>
      {isError && q && <p className="px-4 pb-3 text-[12px] text-[#b42318]">Couldn’t search your apps just now. Try again in a moment.</p>}
      <p className="hidden items-center gap-4 border-t border-[#eceeee] px-4 py-2.5 text-[11px] text-[#6c7272] md:flex">
        <span>↑↓ move</span>
        <span>↵ open</span>
        <span className="ml-auto">{shortcut('J')} Strategist</span>
      </p>
    </Modal>
  );
}
