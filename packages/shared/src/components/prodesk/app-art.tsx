import { cn } from '../../lib/utils';
import { StyledQr } from './styled-qr';
import { PRODESK_APPS } from './app-tile';

/** Pictures for the app cards. Decoration only, so the café in them is made up. */

function MenuPoster({ className }: { className?: string }) {
  return (
    <div className={cn('w-[118px] rounded-[8px] bg-[#17332c] px-3 pb-3 pt-3.5 text-center text-[#f6ecd9] shadow-[0_10px_26px_rgba(16,40,52,.28)]', className)}>
      <p className="text-[7px] uppercase tracking-[0.22em] opacity-80">Harbour Café</p>
      <p className="mt-1 font-serif text-[21px] italic leading-6">Menu</p>
      <StyledQr corner="#17332c" className="mx-auto mt-2 w-[74px] rounded-[5px]" />
      <p className="mt-2 text-[7.5px] opacity-80">Scan for today’s menu</p>
    </div>
  );
}

function PhonePage({ className }: { className?: string }) {
  return (
    <div className={cn('w-[84px] rounded-[14px] border-[3px] border-[#121414] bg-white pb-2 shadow-[0_10px_26px_rgba(16,40,52,.25)]', className)}>
      <div className="h-[46px] rounded-t-[10px] bg-[linear-gradient(140deg,#f3b45f,#d9683c)] px-2 pt-2.5 text-[8px] font-semibold leading-[10px] text-white">
        Spring
        <br />
        menu
      </div>
      {[38, 48, 30, 44].map((w) => (
        <div key={w} className="mx-2 mt-[7px] flex justify-between">
          <span className="h-[4px] rounded-full bg-[#d8dcdc]" style={{ width: w }} />
          <span className="h-[4px] w-2.5 rounded-full bg-[#eceeee]" />
        </div>
      ))}
    </div>
  );
}

function ScansCard({ className }: { className?: string }) {
  return (
    <div className={cn('w-[108px] rounded-[9px] bg-white px-3 py-2.5 text-[#121414] shadow-[0_8px_22px_rgba(16,40,52,.2)]', className)}>
      <p className="text-[8px] text-[#6c7272]">Scans today</p>
      <p className="text-[17px] font-semibold leading-6">412</p>
      <svg viewBox="0 0 84 16" fill="none" stroke={PRODESK_APPS.addey.colour} strokeWidth="2" className="w-full">
        <path d="M1 13C12 11 18 8 28 11C39 14 43 6 54 8C65 10 72 6 83 2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function AddeyArt({ className }: { className?: string }) {
  return (
    <div className={cn('relative h-[190px] w-[268px] shrink-0', className)} aria-hidden>
      <MenuPoster className="absolute left-[14px] top-[8px] -rotate-6" />
      <PhonePage className="absolute left-[128px] top-[26px] rotate-3" />
      <ScansCard className="absolute bottom-[2px] right-0" />
    </div>
  );
}

export function SigkittArt({ className }: { className?: string }) {
  const violet = PRODESK_APPS.sigkitt.colour;
  return (
    <div className={cn('relative h-[190px] w-[268px] shrink-0', className)} aria-hidden>
      <div className="absolute left-2 top-4 w-[236px] -rotate-2 rounded-[10px] bg-white p-4 text-[#121414] shadow-[0_10px_26px_rgba(46,22,78,.25)]">
        <p className="text-[15px] font-semibold leading-5">Mia Kendall</p>
        <p className="text-[10.5px] text-[#4b4f4f]">Marketing Lead · Harbour Café</p>
        <span className="mt-2 block h-[3px] w-9 rounded-full" style={{ background: violet }} />
        <p className="mt-2 text-[10.5px]" style={{ color: violet }}>
          harbourcafe.com.au
        </p>
        <p className="mt-2.5 rounded-[6px] px-2.5 py-2 text-[10.5px] font-semibold text-white" style={{ background: `linear-gradient(90deg,#2e164e,${violet})` }}>
          Spring menu is here →
        </p>
      </div>
    </div>
  );
}
