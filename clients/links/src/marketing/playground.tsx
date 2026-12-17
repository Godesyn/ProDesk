/** "Make a code. Then change it." Try Addey without an account, and keep what you made. */
import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { cn } from '@shared/lib/utils';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { DEMO_SLUG } from '@server/modules/short-links/slug-format';
import { keepFirstCode } from '../app/first-code';
import { bareUrl, shortDisplay, toAddress } from '../app/format';
import { copyLink } from '../app/parts/actions';
import { QR_COLOURS, QR_FRAMES, QR_STYLES } from '../app/parts/qr-choices';
import { MONO, Phone, PhonePage, type DemoPage } from './pictures';

const PAGES: DemoPage[] = [
  { name: 'Winter menu', url: 'harbourcafe.com.au/menu/winter', button: 'Order now', tint: '#d3ecfa' },
  { name: 'Spring menu', url: 'harbourcafe.com.au/menu/spring', button: 'Order now', tint: '#d9f2df' },
  { name: 'Trivia night', url: 'harbourcafe.com.au/events/trivia', button: 'Book a table', tint: '#e6defa' },
  { name: 'Leave a review', url: 'harbourcafe.com.au/review', button: 'Write a review', tint: '#fdebc8' },
];

/** "shop.com/winter-sale" is a page called "Winter sale". */
function pageFor(address: string): DemoPage {
  const url = bareUrl(address);
  const known = PAGES.find((p) => p.url === url);
  if (known) return known;
  const { pathname, hostname } = new URL(address);
  const last = pathname.split('/').filter(Boolean).at(-1)?.replace(/\.\w+$/, '').replace(/[-_+]+/g, ' ').trim();
  const name = last ? last[0]!.toUpperCase() + last.slice(1) : hostname.replace(/^www\./, '');
  return { name, url, button: 'Open', tint: '#e5e9ea' };
}

export function Playground({ price }: { price: string | null }) {
  const [, navigate] = useLocation();
  const [typed, setTyped] = useState(PAGES[0]!.url);
  const [page, setPage] = useState(PAGES[0]!);
  const [problem, setProblem] = useState(false);
  const [look, setLook] = useState<QrConfig>({ dotStyle: 'dots', cornerStyle: 'rounded', cornerColor: QR_COLOURS[0], frameText: QR_FRAMES[0] });
  const [scans, setScans] = useState(0);
  const [saveFirst, setSaveFirst] = useState(false);
  const set = (part: Partial<QrConfig>) => setLook((l) => ({ ...l, ...part }));

  const swap = (to: DemoPage) => {
    setPage(to);
    setTyped(to.url);
    setProblem(false);
  };
  const update = (e: FormEvent) => {
    e.preventDefault();
    const address = toAddress(typed);
    if (address) swap(pageFor(address));
    else setProblem(true);
  };
  const save = () => {
    // The example café isn't theirs, so only an address they typed is worth keeping.
    keepFirstCode({ url: PAGES.includes(page) ? '' : page.url, qr: look });
    navigate('/signup');
  };

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-[minmax(0,420fr)_minmax(0,418fr)_258px]">
      <div className="space-y-5 rounded-[22px] border border-[#e2e4e5] p-5 md:p-7">
        <form onSubmit={update} noValidate>
          <label htmlFor="try-url" className="text-[14px] font-semibold">
            Where should it go?
          </label>
          <div className="mt-2.5 flex gap-2">
            <input
              id="try-url"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-invalid={problem}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              className={cn(
                'h-11 min-w-0 flex-1 rounded-[8px] border px-3 text-[13px] outline-none focus:border-[#2fbdf5] max-md:text-[16px]',
                problem ? 'border-[#d92d20]' : 'border-[#dcdfe0]',
              )}
              style={MONO}
            />
            <button type="submit" className="h-11 rounded-[6px] bg-[#121414] px-[18px] text-[14.5px] font-semibold text-white hover:bg-[#2b2f2f]">
              Update
            </button>
          </div>
          {problem && (
            <p role="alert" className="mt-1.5 text-[13px] text-[#b42318]">
              Type a web address, like yourshop.com/menu
            </p>
          )}
        </form>
        <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className="mr-0.5 text-[#5e6262]">Quick swap:</span>
          {PAGES.map((p) => (
            <button
              key={p.name}
              type="button"
              aria-pressed={p === page}
              onClick={() => swap(p)}
              className={cn(
                'h-9 rounded-full border px-3.5 font-medium transition-colors',
                p === page ? 'border-[#8fd6f5] bg-[#d3ecfa] text-[#0b5c82]' : 'border-[#e2e4e5] hover:bg-[#f5f6f6]',
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
        <Choice label="Style">
          {(['dots', 'square', 'rounded'] as const).map((id) => (
            <Segment key={id} on={look.dotStyle === id} onClick={() => set({ dotStyle: id })}>
              {QR_STYLES.find((s) => s.id === id)!.name}
            </Segment>
          ))}
        </Choice>
        <div role="group" aria-label="Colour">
          <p className="mb-1 text-[14px] font-semibold">Colour</p>
          <div className="-ml-1.5 flex flex-wrap">
            {QR_COLOURS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={look.cornerColor === c} onClick={() => set({ cornerColor: c })} className="p-1.5">
                <span
                  className={cn('block h-6 w-6 rounded-[6px]', look.cornerColor === c && 'ring-2 ring-[#121414] ring-offset-2')}
                  style={{ background: c }}
                />
              </button>
            ))}
          </div>
        </div>
        <Choice label="Frame">
          {[...QR_FRAMES, undefined].map((words) => (
            <Segment key={words ?? 'none'} on={look.frameText === words} onClick={() => set({ frameText: words })}>
              {words ?? 'None'}
            </Segment>
          ))}
        </Choice>
        <p className="rounded-[10px] border border-[#cfeaf7] bg-[#f1fafd] px-3.5 py-3 text-[13.5px] text-[#4b4f4f]">
          Free while you build. {price ? <b className="font-semibold text-[#121414]">{price}/month</b> : 'You pay'} {price ? 'once it’s live.' : 'only once it’s live.'}
        </p>
      </div>

      <div className="flex flex-col items-center justify-center rounded-[22px] border border-[#e2e4e5] bg-[#f5f6f6] p-6 text-center">
        <div className="grid min-h-[244px] place-items-center">
          <CodeQr slug={DEMO_SLUG} config={look} size={204} className="rounded-[14px] shadow-[0_16px_36px_-10px_rgba(10,20,25,.35)]" />
        </div>
        <p className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="break-all text-[15px] text-[#0e7ca8]" style={MONO}>
            {shortDisplay(DEMO_SLUG)}
          </span>
          <button type="button" onClick={() => void copyLink(DEMO_SLUG)} className="h-10 rounded-[6px] border border-[#e2e4e5] bg-white px-4 text-[14.5px] font-medium hover:bg-[#fafafa]">
            Copy
          </button>
        </p>
        <p className="mt-3.5 flex items-center gap-2 text-[13.5px] font-medium text-[#1c7c47]">
          <span className="h-2 w-2 rounded-full bg-[#2a9c5d]" /> This printed code never changes
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {['PNG', 'SVG'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setSaveFirst(true)}
              className="h-9 rounded-full border border-[#e2e4e5] bg-white px-4 text-[13px] font-medium hover:bg-[#fafafa]"
            >
              {type}
            </button>
          ))}
          <button
            type="button"
            onClick={save}
            className="h-10 rounded-[4px] bg-[var(--app)] px-[18px] text-[14.5px] font-semibold text-white transition-colors hover:bg-[var(--app-dark)]"
          >
            Save it — free
          </button>
        </div>
        <p role="status" className="mt-3 text-[13px] text-[#5e6262] empty:hidden">
          {saveFirst ? 'Save it first, so the code you print opens your own page. Then download it as PNG or SVG.' : ''}
        </p>
      </div>

      <div className="text-center md:col-span-2 lg:col-span-1">
        <Phone className="mx-auto h-[522px] w-[258px]">
          <PhonePage key={`${page.url}${scans}`} page={page} className="duration-500 animate-in fade-in slide-in-from-bottom-2" />
          {scans > 0 && (
            <span key={scans} aria-hidden className="pointer-events-none absolute inset-0 bg-[var(--app)] opacity-0 duration-500 animate-out fade-out" />
          )}
        </Phone>
        <button
          type="button"
          onClick={() => setScans(scans + 1)}
          className="mt-4 h-10 rounded-[4px] bg-[var(--app)] px-[18px] text-[14.5px] font-semibold text-white transition-colors hover:bg-[var(--app-dark)]"
        >
          Scan with phone
        </button>
        <p className="mt-3 text-[13px] text-[#5e6262]" aria-live="polite">
          Scans in this demo: <b className="font-semibold text-[#121414]">{scans}</b>
        </p>
      </div>
    </div>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-[14px] font-semibold">{label}</p>
      <div className="inline-flex max-w-full flex-wrap rounded-[9px] bg-[#eceeee] p-[3px]">{children}</div>
    </div>
  );
}

export function Segment({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'h-9 rounded-[7px] px-4 text-[13.5px] font-medium transition-colors',
        on ? 'bg-white text-[#121414] shadow-[0_1px_3px_rgba(0,0,0,.1)]' : 'text-[#5e6262] hover:text-[#121414]',
      )}
    >
      {children}
    </button>
  );
}
