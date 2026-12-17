/** What people can pick for a code's looks, in the app and on the public page. */
import { QR_INK } from '@server/modules/short-links/qr-scan';
import type { QrConfig } from '@server/modules/short-links/qr-config';

export const QR_STYLES: { id: NonNullable<QrConfig['dotStyle']>; name: string }[] = [
  { id: 'square', name: 'Squares' },
  { id: 'dots', name: 'Dots' },
  { id: 'rounded', name: 'Rounded' },
  { id: 'classy', name: 'Classic' },
];

export const QR_FRAMES = ['Scan for menu', 'Scan me'];

/** The design's palette, its light blue a shade deeper so phones find the corners. */
export const QR_COLOURS = [QR_INK, '#11506b', '#4480a0', '#1aa7de', '#0e8a5f', '#34915d', '#a569f9'];
