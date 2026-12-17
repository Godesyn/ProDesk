/** Will a phone read this code? Pure, so the screens can warn while someone is still choosing. */
import { contrast, luminance } from '../../lib/colour.js';
import type { QrConfig } from './qr-config.js';

export const QR_INK = '#111418';
export const QR_PAPER = '#ffffff';

/** Percent of the code a logo covers unless told otherwise, and the most that's safe. */
export const QR_LOGO_DEFAULT = 15;
export const QR_LOGO_MAX = 25;

/** Below this a code is refused; below QR_CONTRAST_GOOD it is only advised against. */
export const QR_CONTRAST_MIN = 3;
export const QR_CONTRAST_GOOD = 4;

/**
 * The corner squares may be lighter than the dots, but not much: a reader finds the
 * code by them. Measured: #93cdee (1.7) is never found, #2fbdf5 (2.1) only in good
 * light, #1aa7de (2.7) as well as black in all but the worst.
 */
export const QR_CORNER_MIN = 2;
export const QR_CORNER_GOOD = 2.6;

export interface QrRisks {
  /** Contrast when it's too low to be comfortable; null when it's fine. */
  contrast: number | null;
  /** The same for the corner squares, when only they are too pale. */
  corners: number | null;
  /** Light marks on a dark ground: many phones can't read that at any contrast. */
  inverted: boolean;
  /** Percent of the code under the logo when that's too much; null when it's fine. */
  logo: number | null;
  /** Too risky to switch on as it is. */
  blocking: boolean;
}

export function qrRisks(config: QrConfig): QrRisks {
  const ink = config.foregroundColor ?? QR_INK;
  const paper = config.backgroundColor ?? QR_PAPER;
  const ratio = contrast(ink, paper);
  const inverted = luminance(ink) > luminance(paper);
  const eyes = contrast(config.cornerColor ?? ink, paper);
  const logo = config.logoUrl ? (config.logoSize ?? QR_LOGO_DEFAULT) : 0;
  return {
    contrast: ratio < QR_CONTRAST_GOOD ? ratio : null,
    corners: ratio >= QR_CONTRAST_GOOD && eyes < QR_CORNER_GOOD ? eyes : null,
    inverted,
    logo: logo > QR_LOGO_MAX ? logo : null,
    blocking: ratio < QR_CONTRAST_MIN || eyes < QR_CORNER_MIN,
  };
}
