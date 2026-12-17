import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronUp, Maximize2, Minus, PanelRight, X } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { useCurrentUser } from '@shared/auth/auth-context';
import { MessagePanel } from '@shared/pages/chat/message-panel';
import type { DeskApp } from '@server/modules/desk/apps';
import type { Brand } from '../suite/data';
import { IconBtn, Orb, shortcut } from '@shared/components/prodesk/ui';

/**
 * Where the Strategist sits: beside the page, as a pill in the corner, as a
 * floating window, or as a phone sheet. It is one conversation, and the chat may
 * be mounted only once at a time, so there is one component with four shapes.
 */
export type StrategistAs = 'panel' | 'pill' | 'window' | 'sheet';

const SUGGESTIONS = [
  'What needs my attention?',
  'Summarise my week',
  'Get something up',
  'Write something for me',
  'How’s my brand doing?',
  'Find the right app',
];

/**
 * The chat is shared with the older screens, which are green. In the desk it wears
 * ProDesk's ink and greys instead; only inside the Strategist, so nothing else changes.
 */
const DESK_COLOURS = {
  '--color-accent': '#121414',
  '--color-accent-hover': '#2b2f2f',
  '--color-accent-ring': 'rgba(18, 20, 20, 0.35)',
  '--color-success': '#117a46',
  '--color-paper': '#f5f6f6',
  '--color-card': '#ffffff',
  '--color-inset': '#f5f6f6',
} as CSSProperties;

/** The app open beside the Strategist, and its page. */
export interface StrategistPlace {
  app: DeskApp;
  path: string;
}

const APP_NAME: Record<DeskApp, string> = { addey: 'Addey', sigkitt: 'SigKitt' };

/** What to ask first while that app is open. */
const APP_SUGGESTIONS: Record<DeskApp, string[]> = {
  sigkitt: ['Who hasn’t installed yet?', 'Design a Christmas signature', 'Nudge people to install', 'Add people from a list'],
  addey: ['Which code gets the most scans?', 'Make a short link', 'Plan a campaign', 'Is any link not working?'],
};

export function Strategist({
  brand,
  as,
  question,
  onAsked,
  onChange,
  canPin,
  place,
}: {
  brand: Brand;
  as: StrategistAs;
  /** The app open beside it, if any: the Strategist is told, and suggests things for it. */
  place: StrategistPlace | null;
  /** Sent as soon as the chat is ready, e.g. from search. */
  question: string | null;
  onAsked: () => void;
  onChange: (as: StrategistAs) => void;
  /** False where a side panel has no room (a narrow screen, or an app window wants the width). */
  canPin: boolean;
}) {
  if (as === 'pill') {
    return (
      <button
        type="button"
        onClick={() => onChange('window')}
        className="fixed bottom-5 right-5 z-40 flex h-11 items-center gap-2.5 rounded-full bg-[#121414] pl-1.5 pr-4 text-white shadow-[0_10px_30px_rgba(0,0,0,.28)] outline-none hover:bg-[#2b2f2f] focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-2"
      >
        <Orb className="h-8 w-8" />
        <span className="text-[12.5px] font-semibold">Strategist</span>
        <span className="text-[12px] text-[#b3b8b9]">Ask anything…</span>
        <kbd className="font-sans text-[11px] text-[#b3b8b9]">{shortcut('J')}</kbd>
        <ChevronUp className="h-3.5 w-3.5 text-[#b3b8b9]" />
      </button>
    );
  }

  const chat = <Conversation key={brand.id} brand={brand} question={question} onAsked={onAsked} place={place} />;
  const app = place && APP_NAME[place.app];

  if (as === 'panel') {
    return (
      <aside className="sticky top-0 hidden h-screen w-[336px] shrink-0 p-2 pl-0 md:block" aria-label="Strategist">
        <div className="flex h-full flex-col overflow-hidden rounded-[14px] border border-[#e2e4e5] bg-white">
          <Header brand={brand} app={app}>
            <IconBtn label="Open in its own window" onClick={() => onChange('window')}>
              <Maximize2 className="h-3.5 w-3.5" />
            </IconBtn>
            <IconBtn label="Hide the Strategist" onClick={() => onChange('pill')}>
              <X className="h-4 w-4" />
            </IconBtn>
          </Header>
          {chat}
        </div>
      </aside>
    );
  }

  if (as === 'sheet') {
    return (
      <div className="fixed inset-0 z-50 flex items-end bg-black/35" onClick={(e) => e.target === e.currentTarget && onChange('pill')}>
        <div role="dialog" aria-modal="true" aria-label="Strategist" className="flex h-[82dvh] w-full flex-col overflow-hidden rounded-t-[18px] bg-white">
          <Header brand={brand} app={app}>
            <IconBtn label="Close" onClick={() => onChange('pill')}>
              <X className="h-5 w-5" />
            </IconBtn>
          </Header>
          {chat}
        </div>
      </div>
    );
  }

  return (
    <FloatingWindow
      brand={brand}
      app={app}
      controls={
        <>
          {canPin && (
            <IconBtn label={app ? `Pin beside ${app}` : 'Pin beside the page'} onClick={() => onChange('panel')}>
              <PanelRight className="h-3.5 w-3.5" />
            </IconBtn>
          )}
          <IconBtn label="Hide the Strategist" onClick={() => onChange('pill')}>
            <Minus className="h-4 w-4" />
          </IconBtn>
        </>
      }
    >
      {chat}
    </FloatingWindow>
  );
}

function Header({ brand, app, children }: { brand: Brand; app?: string | null; children: ReactNode }) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[#eceeee] pl-3.5 pr-2">
      <Orb className="h-8 w-8" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold leading-4">
          Strategist
          {app && <span className="rounded-full bg-[#f0f1f1] px-1.5 py-px text-[10.5px] font-medium text-[#4b4f4f]">{app}</span>}
        </p>
        <p className="truncate text-[11px] leading-4 text-[#6c7272]">Knows everything about {brand.name}</p>
      </div>
      {children}
    </div>
  );
}

/** Starts in the corner and can be dragged by its title bar. */
function FloatingWindow({ brand, app, controls, children }: { brand: Brand; app?: string | null; controls: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  // Keep the title bar reachable when the browser window shrinks.
  useEffect(() => {
    const clamp = () => setAt((p) => p && { x: Math.min(p.x, innerWidth - 160), y: Math.min(p.y, innerHeight - 60) });
    addEventListener('resize', clamp);
    return () => removeEventListener('resize', clamp);
  }, []);

  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Strategist"
      className="fixed z-40 flex h-[min(620px,calc(100vh-40px))] w-[440px] flex-col overflow-hidden rounded-[14px] border border-[#dcdfe0] bg-white shadow-[0_24px_70px_rgba(0,0,0,.24)]"
      style={at ? { left: at.x, top: at.y } : { right: 20, bottom: 20 }}
    >
      <div
        className="cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const r = box.current!.getBoundingClientRect();
          const grip = { x: e.clientX - r.left, y: e.clientY - r.top };
          const bar = e.currentTarget;
          bar.setPointerCapture(e.pointerId);
          const move = (m: PointerEvent) =>
            setAt({
              x: Math.max(0, Math.min(m.clientX - grip.x, innerWidth - r.width)),
              y: Math.max(0, Math.min(m.clientY - grip.y, innerHeight - 60)),
            });
          const stop = () => {
            bar.removeEventListener('pointermove', move);
            bar.removeEventListener('pointerup', stop);
            bar.removeEventListener('pointercancel', stop);
          };
          bar.addEventListener('pointermove', move);
          bar.addEventListener('pointerup', stop);
          bar.addEventListener('pointercancel', stop);
        }}
      >
        <Header brand={brand} app={app}>
          {controls}
        </Header>
      </div>
      {children}
    </div>
  );
}

function Conversation({ brand, question, onAsked, place }: { brand: Brand; question: string | null; onAsked: () => void; place: StrategistPlace | null }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { data: me } = useCurrentUser();
  const { data: identities } = useQuery(trpc.chat.identities.queryOptions());
  const identity = useMemo(
    () => identities?.find((i) => i.type === 'brand' && i.entityId === brand.id) ?? null,
    [identities, brand.id],
  );

  // Brands from before the assistant existed get their conversation on first use.
  const ensure = useMutation({
    ...trpc.brands.ensureAiThread.mutationOptions(),
    onSuccess: () => qc.invalidateQueries({ queryKey: trpc.brands.mine.queryKey() }),
  });
  const { mutate: ensureThread } = ensure;
  const threadId = brand.chatbotThreadId ?? ensure.data?.threadId ?? null;
  useEffect(() => {
    if (!threadId) ensureThread({ brandId: brand.id });
  }, [threadId, brand.id, ensureThread]);

  // The chat hands over a new `send` every time it renders, so it can't be state:
  // each one would render the chat again, forever.
  const send = useRef<((text: string) => void) | null>(null);
  const [loaded, setLoaded] = useState(false);
  const registerSend = useCallback((fn: ((text: string) => void) | null) => {
    send.current = fn;
    if (fn) setLoaded(true);
  }, []);
  const access = useQuery({
    ...trpc.featureSubscriptions.aiAccess.queryOptions({ threadId: threadId ?? '' }),
    enabled: !!threadId,
  });
  const ready = loaded && access.data?.entitled;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!question) asked.current = null;
    // Each question once, however often this runs before the parent clears it.
    if (!question || !ready || asked.current === question) return;
    asked.current = question;
    send.current?.(question);
    onAsked();
  }, [question, ready, onAsked]);

  if (!threadId) {
    return (
      <p className="grid flex-1 place-items-center p-8 text-center text-[12.5px] text-[#6c7272]">
        {ensure.isError ? 'The Strategist isn’t available right now. Try again in a moment.' : 'Getting your Strategist ready…'}
      </p>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col" style={DESK_COLOURS}>
      <MessagePanel
        key={threadId}
        threadId={threadId}
        threadName="Strategist"
        isAiThread
        hideHeader
        suggestions={place ? APP_SUGGESTIONS[place.app] : SUGGESTIONS}
        place={place ? `${place.app} ${place.path}` : undefined}
        meId={me?.id}
        identity={identity}
        onOpenProject={() => {}}
        onRead={() => {}}
        registerAiSend={registerSend}
      />
    </div>
  );
}
