/** The drawings on Addey's public page. Every code in them is real and opens Addey's site. */
import type { ReactNode } from 'react';
import { Check } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { DEMO_SLUG } from '@server/modules/short-links/slug-format';

export const MONO = { fontFamily: "'JetBrains Mono', ui-monospace, monospace" };

/** One code for the whole page: changing where it goes never changes how it looks. */
export const DemoQr = ({ config, size, className }: { config?: QrConfig; size: number; className?: string }) => (
  <CodeQr slug={DEMO_SLUG} config={{ cornerStyle: 'rounded', ...config }} size={size} bare className={className} />
);

/** A phone with a page on it. Size it with `className`. */
export function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('relative overflow-hidden rounded-[34px] border-[9px] border-[#0f1111] bg-white shadow-[0_24px_50px_-16px_rgba(10,30,40,.35)]', className)}>
      {children}
    </div>
  );
}

export const Notch = ({ className }: { className?: string }) => <span className={cn('block h-[18px] w-[64px] rounded-full bg-[#0f1111]', className)} />;

/** Grey lines standing in for text. */
export const Lines = ({ widths }: { widths: number[] }) => (
  <div className="space-y-3">
    {widths.map((w, i) => (
      <span key={i} className="block h-[6px] rounded-full bg-[#eceeee]" style={{ width: `${w}%` }} />
    ))}
  </div>
);

export function Poster({ className }: { className?: string }) {
  return (
    <div className={cn('flex h-[312px] w-[236px] flex-col rounded-[18px] bg-[#f4efe8] p-6 text-left text-[#121414] shadow-[0_22px_44px_-14px_rgba(40,30,15,.3)]', className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#8f6b47]">Harbour Café</p>
      <p className="mt-2.5 text-[35px] font-bold leading-[36px] tracking-[-0.03em]">
        Today’s
        <br />
        menu
      </p>
      <div className="mt-auto flex items-end gap-3">
        <span className="rounded-[10px] bg-white p-1.5">
          <DemoQr size={86} />
        </span>
        <p className="pb-1 text-[12px] font-semibold leading-[15px]">
          Scan for
          <br />
          today’s menu
        </p>
      </div>
    </div>
  );
}

/** Where the code goes, with the old page crossed out. */
export function Destination({ className }: { className?: string }) {
  return (
    <div className={cn('w-[200px] rounded-[16px] bg-white p-4 text-left shadow-[0_18px_36px_-12px_rgba(10,30,40,.3)]', className)}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#4b4f4f]">Destination</p>
      <p className="mt-2 text-[12.5px] leading-5" style={MONO}>
        <s className="text-[#8a8f8f]">/menu/autumn</s>
        <br />
        <span className="text-[#0e7ca8]">/menu/winter</span>
      </p>
      <p className="mt-1 flex items-center gap-1 text-[12.5px] font-semibold text-[#1c7c47]">
        <Check className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden /> Same printed code
      </p>
    </div>
  );
}

export function ScansToday({ className }: { className?: string }) {
  return (
    <div className={cn('w-[176px] rounded-[16px] bg-[#0f1111] p-4 text-left text-white shadow-[0_18px_36px_-12px_rgba(0,0,0,.45)]', className)}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/70">Scans today</p>
      <p className="mt-1 text-[33px] font-medium leading-10 tracking-[-0.02em]">412</p>
      <svg viewBox="0 0 144 28" className="mt-2 w-full" fill="none" aria-hidden>
        <path d="M1 25C18 20 34 24 50 19S80 20 94 14s34-4 49-12" stroke="#2fbdf5" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export interface DemoPage {
  name: string;
  /** Without "https://". */
  url: string;
  button: string;
  tint: string;
}

/** What a page looks like on the phone that scanned for it. */
export function PhonePage({ page, short, className }: { page: DemoPage; short?: boolean; className?: string }) {
  return (
    <div className={cn('flex h-full flex-col px-4 pb-4 pt-4 text-left', className)}>
      <Notch className="mx-auto" />
      <p className="mt-4 truncate text-[11px] text-[#5e6262]" style={MONO}>
        {page.url.split('/')[0]}
      </p>
      <p className="mt-2 line-clamp-2 text-[22px] font-semibold leading-7 tracking-[-0.02em]">{page.name}</p>
      <span className={cn('mt-3 block shrink-0 rounded-[12px]', short ? 'h-[84px]' : 'h-[150px]')} style={{ background: page.tint }} />
      <div className="mt-4">
        <Lines widths={short ? [94, 74] : [94, 74, 84, 60]} />
      </div>
      <span className="mt-auto grid h-9 shrink-0 place-items-center rounded-[4px] bg-[#bfe7fa] text-[13.5px] font-semibold text-[#0b5c82]">{page.button}</span>
    </div>
  );
}

/** The whole opening picture, drawn at 512 × 500. */
export function HeroPicture() {
  return (
    <div
      className="relative h-[500px] w-[512px] overflow-hidden rounded-[28px]"
      style={{ background: 'linear-gradient(160deg, #eef9fe 0%, #cfeefb 60%, #bfe6f7 100%)' }}
      role="img"
      aria-label="A printed menu poster with a QR code, and the phone that scanned it. Its page was changed from the autumn menu to the winter menu without a reprint."
    >
      <Poster className="absolute left-[50px] top-[60px] -rotate-[4deg]" />
      <Phone className="absolute left-[292px] top-[58px] h-[420px] w-[188px]">
        <div className="p-4">
          <Notch />
          <p className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">Winter menu</p>
          <span className="my-3.5 block h-[112px] rounded-[12px] bg-[#d3ecfa]" />
          <Lines widths={[100, 80, 90]} />
        </div>
      </Phone>
      <ScansToday className="absolute bottom-[18px] left-[28px]" />
      <Destination className="absolute bottom-[24px] right-[22px]" />
    </div>
  );
}
