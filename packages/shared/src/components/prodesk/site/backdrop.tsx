import { cn } from '../../../lib/utils';
import closingLeft from './art/closing-left.webp';
import closingRight from './art/closing-right.webp';
import heroLeft from './art/hero-left.webp';
import heroRight from './art/hero-right.webp';

/**
 * The "folded-panel artwork" from Figma behind the dark sections.
 *
 * Figma draws it on a 1440-wide frame, so on wider screens it stays on a
 * centred 1440 box (its outer edges fade into the background) and narrower
 * screens crop the outer edges.
 *
 * - `hero`: soft panels from 223px down, with Figma's edge fades on their
 *   inner sides. Figma's phone layout has none, so phones show plain dark.
 * - `closing`: sharp panels the full height of the section. `strips` adds the
 *   five thin panels in the middle (ProDesk only). On phones the panels shrink
 *   to 55% and hang 110px off each side at 70% opacity, as in Figma.
 */
export function Backdrop({ variant, strips = false }: { variant: 'hero' | 'closing'; strips?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {variant === 'hero' ? <Hero /> : <Closing strips={strips} />}
    </div>
  );
}

/** The 1440 frame Figma lays the artwork on. */
const FRAME = 'absolute inset-y-0 left-1/2 w-[1440px] -translate-x-1/2';
/** Fades the outer edge into the background once the screen is wider than the frame. */
const FADE_LEFT = 'min-[1441px]:[mask-image:linear-gradient(to_right,transparent,#000_64px)]';
const FADE_RIGHT = 'min-[1441px]:[mask-image:linear-gradient(to_left,transparent,#000_64px)]';
/** Left edge of each 64.8px middle strip on the 1440 frame. */
const STRIPS = [486, 626, 702, 785, 893];

function Hero() {
  // The exports include the 6px blur spill, so each image is 12px larger than
  // its 360 × 838.8 box and sits 6px further out.
  return (
    <div className={cn(FRAME, 'hidden md:block')}>
      <img src={heroLeft} alt="" className={cn('absolute left-[-6px] top-[217px] h-[851px] w-[372px]', FADE_LEFT)} />
      <img src={heroRight} alt="" className={cn('absolute right-[-6px] top-[217px] h-[851px] w-[372px]', FADE_RIGHT)} />
      <div className="absolute left-[316.8px] top-[223px] h-[838.8px] w-[43.2px] bg-[linear-gradient(270deg,#080808_0%,rgba(8,8,8,0)_100%)]" />
      <div className="absolute right-[316.8px] top-[223px] h-[838.8px] w-[43.2px] bg-[linear-gradient(90deg,#080808_0%,rgba(8,8,8,0)_100%)]" />
    </div>
  );
}

function Closing({ strips }: { strips: boolean }) {
  const panel =
    'absolute bottom-0 h-[265.32px] w-[221.76px] object-cover object-top opacity-70 md:top-0 md:h-full md:w-[403.2px] md:opacity-100';
  return (
    <div className="absolute inset-0 md:right-auto md:left-1/2 md:w-[1440px] md:-translate-x-1/2">
      <img src={closingLeft} alt="" className={cn(panel, 'left-[-110px] md:left-0', FADE_LEFT)} />
      <img src={closingRight} alt="" className={cn(panel, 'right-[-110px] md:right-0', FADE_RIGHT)} />
      {strips &&
        STRIPS.map((left) => (
          <div
            key={left}
            className="absolute top-[25.2px] hidden h-[457.2px] w-[64.8px] bg-[linear-gradient(90deg,#060606_0%,#1f1f1f_80%,#080808_100%)] md:block"
            style={{ left }}
          />
        ))}
    </div>
  );
}
