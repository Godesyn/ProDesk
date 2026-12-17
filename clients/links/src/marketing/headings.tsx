import type { ReactNode } from 'react';
import { cn } from '@shared/lib/utils';

/** A button in Addey's blue, added to SITE_BUTTON. */
export const BLUE = 'bg-[var(--app)] text-white hover:bg-[var(--app-dark)]';

export const Pill = ({ dark, children }: { dark?: boolean; children: ReactNode }) => (
  <span className={cn('inline-flex h-[30px] items-center rounded-full px-3 text-[13px]', dark ? 'bg-white/10 text-white/90' : 'bg-[#eceeee] text-[#4b4f4f]')}>
    {children}
  </span>
);

/** The centred heading of a section. Its second half is grey, or in Addey's blue. */
export function Heading({
  pill,
  title,
  grey,
  blue,
  sub,
  split,
}: {
  pill?: string;
  title: string;
  grey?: string;
  blue?: string;
  sub?: string;
  /** The second half starts its own line. */
  split?: boolean;
}) {
  return (
    <div className="text-center">
      {pill && (
        <p className="mb-4">
          <Pill>{pill}</Pill>
        </p>
      )}
      <h2 className="text-balance text-[32px] font-semibold leading-[36px] tracking-[-0.045em] md:text-[54px] md:leading-[57px]">
        {title} {split && <br />}
        {grey && <span className="text-[#a5a9a9]">{grey}</span>}
        {blue && <span className="text-[#1f9fd0]">{blue}</span>}
      </h2>
      {sub && (
        <p className="mx-auto mt-4 max-w-[620px] text-balance text-[16px] leading-6 text-[#5e6262] md:text-[18px] md:leading-[25px]">{sub}</p>
      )}
    </div>
  );
}

/** The heading beside a picture. */
export function SideHeading({ pill, title, grey, dark }: { pill: string; title: string; grey: string; dark?: boolean }) {
  return (
    <>
      <Pill dark={dark}>{pill}</Pill>
      <h2 className="mt-5 text-[34px] font-semibold leading-[38px] tracking-[-0.05em] md:text-[52px] md:leading-[56px]">
        {title}
        <br />
        <span className={dark ? 'text-[#7c8080]' : 'text-[#a5a9a9]'}>{grey}</span>
      </h2>
    </>
  );
}
