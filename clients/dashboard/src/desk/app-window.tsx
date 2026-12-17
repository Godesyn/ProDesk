import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronsUpDown, Maximize2, Minimize2, Minus, X } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { isProdeskOrigin, SUITE_MESSAGE, useOnChange, type SuiteMessage } from '@shared/lib/embed';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import type { Brand, SuiteApp } from '../suite/data';
import { WordmarkTile } from '../suite/icons';
import { OPEN_APPS, SUITE_ID, isDeskApp } from './apps';
import { IconBtn } from '@shared/components/prodesk/ui';

/**
 * An app that lives on its own address (Addey, SigKitt, …) shown inside ProDesk.
 * It stays loaded while it's put away, so coming back is instant and a
 * half-finished code is still there.
 */
export interface OpenWindow {
  /** 'addey' | 'sigkitt', or the id of an earlier tool. */
  id: string;
  suite: SuiteApp;
  /** Null while the sign-in for the app's own address is being prepared. */
  url: string | null;
}

export const windowName = (w: Pick<OpenWindow, 'id' | 'suite'>) => (isDeskApp(w.id) ? PRODESK_APPS[w.id].name : w.suite.name);

function WindowTile({ window: w, className }: { window: OpenWindow; className?: string }) {
  return isDeskApp(w.id) ? (
    <AppTile app={w.id} className={className} />
  ) : (
    <span className={cn('flex shrink-0', className)}>
      <WordmarkTile app={w.suite} size={24} radius={6} />
    </span>
  );
}

export function AppWindow({
  window: w,
  brand,
  shown,
  isMobile,
  onMinimise,
  onClose,
  onSwitch,
  onMessage,
}: {
  window: OpenWindow;
  brand: Brand;
  shown: boolean;
  isMobile: boolean;
  onMinimise: () => void;
  onClose: () => void;
  onSwitch: (id: (typeof OPEN_APPS)[number]) => void;
  onMessage: (message: Partial<SuiteMessage>) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const name = windowName(w);
  // Addey and SigKitt leave room for the buttons at their top; the earlier tools get a bar of their own.
  const bar = !isMobile && !isDeskApp(w.id);

  // A new address (another page inside the app) loads again.
  useEffect(() => setLoaded(false), [w.url]);

  // The Strategist changed something: the app reads it again.
  useOnChange(
    useCallback(() => {
      if (!w.url) return;
      const message: SuiteMessage = { type: SUITE_MESSAGE, action: 'refresh' };
      frame.current?.contentWindow?.postMessage(message, new URL(w.url, location.href).origin);
    }, [w.url]),
  );

  // Only our own apps, and only the frame we opened, may talk to us.
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      const message = e.data as Partial<SuiteMessage> | null;
      if (e.source === frame.current?.contentWindow && isProdeskOrigin(e.origin) && message?.type === SUITE_MESSAGE) {
        handler.current(message);
      }
    };
    addEventListener('message', listen);
    return () => removeEventListener('message', listen);
  }, []);

  return (
    <section
      aria-label={name}
      aria-busy={!loaded}
      hidden={!shown}
      className={cn(
        'flex-col overflow-hidden bg-white',
        shown && 'flex',
        // On a phone ProDesk's own tabs stay in reach underneath.
        isMobile ? 'fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] top-0 z-20' : full ? 'fixed inset-0 z-40' : 'absolute inset-2 z-20 rounded-[14px] border border-[#dcdfe0] shadow-[0_10px_40px_rgba(0,0,0,.08)]',
      )}
    >
      {isMobile && <PhoneBar window={w} name={name} brand={brand} onBack={onMinimise} onSwitch={onSwitch} />}
      {bar && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[#eceeee] pl-3">
          <WindowTile window={w} className="h-5 w-5" />
          <span className="text-[12.5px] font-semibold">{name}</span>
          <span className="truncate text-[12px] text-[#6c7272]">in {brand.name}</span>
        </div>
      )}
      {!isMobile && (
        <div className={cn('absolute right-4 top-1.5 z-10 flex rounded-[8px] bg-white/90 backdrop-blur', bar && 'right-1.5')}>
          <IconBtn label={`Put ${name} away`} onClick={onMinimise}>
            <Minus className="h-4 w-4" />
          </IconBtn>
          <IconBtn label={full ? 'Smaller' : 'Full screen'} onClick={() => setFull((f) => !f)}>
            {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </IconBtn>
          <IconBtn label={`Close ${name}`} onClick={onClose}>
            <X className="h-4 w-4" />
          </IconBtn>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        {w.url && (
          <iframe
            ref={frame}
            title={name}
            src={w.url}
            allow="clipboard-write"
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 h-full w-full border-0"
          />
        )}
        {!loaded && (
          <div role="status" className="absolute inset-0 grid place-items-center bg-white">
            <div className="flex flex-col items-center gap-3 text-[13px] text-[#6c7272]">
              <WindowTile window={w} className="h-12 w-12 animate-pulse" />
              Opening {name}…
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Back, which app this is and in which brand, and a switch to the other app. */
function PhoneBar({
  window: w,
  name,
  brand,
  onBack,
  onSwitch,
}: {
  window: OpenWindow;
  name: string;
  brand: Brand;
  onBack: () => void;
  onSwitch: (id: (typeof OPEN_APPS)[number]) => void;
}) {
  const other = isDeskApp(w.id) ? OPEN_APPS.find((id) => id !== w.id) : undefined;
  return (
    <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[#eceeee] px-2 pt-[env(safe-area-inset-top)]">
      <IconBtn label="Back to ProDesk" onClick={onBack} className="h-10 w-10">
        <ArrowLeft className="h-5 w-5" />
      </IconBtn>
      <WindowTile window={w} className="h-8 w-8" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-[18px]">{name}</p>
        <p className="truncate text-[11.5px] leading-4 text-[#6c7272]">In {brand.name}</p>
      </div>
      {other && (
        <button
          type="button"
          onClick={() => onSwitch(other)}
          aria-label={`Switch to ${PRODESK_APPS[other].name}`}
          className="flex h-10 items-center gap-1.5 rounded-[8px] border border-[#e2e4e5] px-2"
        >
          <AppTile app={other} className="h-6 w-6" />
          <ChevronsUpDown className="h-3.5 w-3.5 text-[#6c7272]" />
        </button>
      )}
    </div>
  );
}

/** The older catalogue entry behind a window id. */
export const suiteIdFor = (id: string) => (isDeskApp(id) ? SUITE_ID[id] : id);
