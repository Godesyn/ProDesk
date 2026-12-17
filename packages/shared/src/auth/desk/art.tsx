import type { ReactNode } from 'react';
import { ArrowUpRight, Check } from '../../components/icons';
import { cn } from '../../lib/utils';
import { AppTile, PRODESK_APPS } from '../../components/prodesk/app-tile';
import { StyledQr } from '../../components/prodesk/styled-qr';
import { initialsOf } from '../../components/prodesk/ui';
import type { StarterApp } from './starter-app';

/**
 * The sample content on the dark panel. All of it is decoration (the layout
 * hides it from screen readers), so the café, its numbers and links are made up.
 */

const CARD = 'rounded-[12px] border border-white/10 bg-[#1b2022]/95';

function DestinationCard({ className }: { className?: string }) {
  return (
    <div className={cn(CARD, 'w-[228px] px-[18px] py-4', className)}>
      <p className="text-[11px] uppercase tracking-[0.04em] text-[#b3b8b9]">Destination</p>
      <p className="mt-3 text-[13px] text-[#d9dcdc]">harbourcafe.com</p>
      <p className="mt-1.5 flex items-center gap-1 text-[15px] font-medium text-[#3cc6f7]">
        <ArrowUpRight className="h-3.5 w-3.5" /> /menu/spring
      </p>
      <p className="mt-2 flex items-center gap-1 text-[12px] text-[#4fb68a]">
        <Check className="h-3 w-3" /> Same printed code
      </p>
    </div>
  );
}

function ScansCard({ className }: { className?: string }) {
  return (
    <div className={cn(CARD, 'w-[172px] px-[18px] py-4', className)}>
      <p className="text-[11px] uppercase tracking-[0.04em] text-[#b3b8b9]">Scans today</p>
      <p className="mt-2 text-[30px] font-semibold leading-9">412</p>
      <svg viewBox="0 0 136 18" className="mt-2 w-full" fill="none" stroke="#3cc6f7" strokeWidth="2">
        <path d="M1 14C18 12 30 10 46 13C62 16 70 8 86 10C104 12 118 7 135 3" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function SignatureSample({ className }: { className?: string }) {
  const violet = PRODESK_APPS.sigkitt.colour;
  return (
    <div className={cn('w-[270px] rounded-[12px] bg-white p-5 text-[#0a0a0a]', className)}>
      <p className="text-[19px] font-semibold leading-6">Mia Kendall</p>
      <p className="mt-0.5 text-[13px] text-[#4b4f4f]">Marketing Lead · Harbour Café</p>
      <span className="mt-2.5 block h-[3px] w-11 rounded-full" style={{ background: violet }} />
      <p className="mt-2.5 text-[13px]" style={{ color: violet }}>
        harbourcafe.com.au
      </p>
      <p
        className="mt-3 rounded-[8px] px-3 py-2.5 text-[13px] font-semibold text-white"
        style={{ background: `linear-gradient(90deg, #2e164e, ${violet})` }}
      >
        Spring menu is here →
      </p>
    </div>
  );
}

/** Create your account. */
export function StartArt({ app }: { app: StarterApp | null }) {
  if (app === 'sigkitt') {
    return (
      <div className="relative h-[300px] w-[480px]">
        <SignatureSample className="absolute left-0 top-6" />
        <AppTile app="sigkitt" className="absolute left-[236px] top-0 h-[50px] w-[50px]" />
        <div className={cn(CARD, 'absolute left-[296px] top-[70px] w-[184px] px-[18px] py-4')}>
          <p className="text-[11px] uppercase tracking-[0.04em] text-[#b3b8b9]">Your team</p>
          <p className="mt-2 text-[30px] font-semibold leading-9">12</p>
          <p className="mt-1 flex items-center gap-1 text-[12px] text-[#4fb68a]">
            <Check className="h-3 w-3" /> Same design for all
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="relative h-[322px] w-[480px]">
      <div className="absolute left-0 top-6 flex h-[298px] w-[231px] flex-col rounded-[12px] bg-[#f6efe2] p-[22px] text-[#0a0a0a]">
        <p className="text-[10px] uppercase tracking-[0.04em] text-[#6c6658]">Harbour Café</p>
        <p className="mt-3 text-[31px] font-semibold leading-[41px] tracking-[-0.01em]">
          Winter
          <br />
          menu
        </p>
        <div className="mt-auto flex items-end gap-4">
          <StyledQr corner="#0a0a0a" className="w-[84px]" />
          <p className="text-[11px] font-medium leading-[13px]">
            Scan for
            <br />
            today’s menu
          </p>
        </div>
      </div>
      <AppTile app="addey" className="absolute left-[168px] top-0 h-[50px] w-[50px]" />
      <DestinationCard className="absolute left-[256px] top-[42px]" />
      <ScansCard className="absolute left-[288px] top-[196px]" />
    </div>
  );
}

/** Check your inbox. */
export function InboxArt() {
  return (
    <div className="relative h-[380px] w-[470px]">
      <DestinationCard className="absolute left-0 top-0 origin-top-left scale-[1.36]" />
      <AppTile app="addey" className="absolute left-[338px] top-[66px] h-[64px] w-[64px]" />
      <AppTile app="sigkitt" className="absolute left-[92px] top-[208px] h-[64px] w-[64px]" />
      <ScansCard className="absolute left-[184px] top-[194px] origin-top-left scale-[1.36]" />
    </div>
  );
}


/** Name your brand. The chip on top follows what is being typed. */
export function BrandArt({ name, logo }: { name: string; logo: string | null }) {
  const shown = name.trim() || 'Harbour Café';
  return (
    <div className="w-[430px]">
      <div className="flex h-[68px] w-[306px] items-center gap-3.5 rounded-[12px] border border-white/15 bg-[#2a2f31]/95 px-4">
        <span className="grid h-[38px] w-[38px] shrink-0 place-items-center overflow-hidden rounded-[8px] bg-[#454b4d] text-[14px] font-semibold">
          {logo ? <img src={logo} alt="" className="h-full w-full bg-white object-contain" /> : initialsOf(shown)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[17px] font-semibold leading-6">{shown}</span>
          <span className="block text-[10px] uppercase tracking-[0.04em] text-[#b3b8b9]">Active brand</span>
        </span>
      </div>
      <div className="mt-7 flex gap-6">
        <div className="flex h-[298px] w-[266px] flex-col items-center rounded-[14px] bg-[#f7f8f8] pt-6 text-[#0a0a0a]">
          <div className="rounded-[10px] bg-[#0a0d0e] p-2 pb-2.5 text-center">
            <StyledQr corner="#0a0a0a" className="w-[110px] rounded-[5px]" />
            <p className="mt-2 text-[12px] font-medium text-white">Scan for menu</p>
          </div>
          <p className="mt-4 text-[12px] text-[#0b6e99]">addey.com/try-k7f2</p>
          <p className="mt-2 text-[11px] text-[#3c8a56]">● This printed code never changes</p>
          <p className="mt-3 rounded-[5px] bg-[#0f2a35] px-3.5 py-2 text-[11px] font-semibold text-white">
            Save it — free
          </p>
        </div>
        <div className="grid grid-cols-2 content-between gap-x-[15px]">
          {(['addey', 'shop', 'verdict', 'sigkitt', 'services', 'squeeze', 'brand-kit', 'people'] as const).map(
            (app) => (
              <AppTile key={app} app={app} className="h-[61px] w-[61px]" />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/** Build free, pay when it's live: switches that are on, and one that isn't. */
export function SwitchesArt({ rows }: { rows: { label: string; on: boolean; price: ReactNode }[] }) {
  return (
    <div className="flex w-[480px] flex-col gap-4">
      {rows.map((r) => (
        <div key={r.label} className="flex h-[60px] items-center rounded-[8px] bg-[#232a2d]/95 px-5 text-[16px]">
          <span className={cn('flex h-6 w-11 rounded-full p-0.5', r.on ? 'justify-end bg-[#2ebcf4]' : 'bg-[#5c6465]')}>
            <span className="h-5 w-5 rounded-full bg-white" />
          </span>
          <span className="ml-5 font-medium">{r.label}</span>
          <span className={cn('ml-auto', !r.on && 'text-[#8f9697]')}>{r.price}</span>
        </div>
      ))}
    </div>
  );
}
