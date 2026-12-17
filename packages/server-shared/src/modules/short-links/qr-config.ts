import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** How a code is drawn. Every field is optional: an empty config is a plain black square code. */
export const qrConfigSchema = z.object({
  logoUrl: z.string().url().optional(),
  /** Percent of the code the logo may cover. See qr-scan.ts for how much is too much. */
  logoSize: z.number().min(5).max(30).optional(),
  foregroundColor: hex.optional(),
  backgroundColor: hex.optional(),
  /** The three corner squares. Falls back to the foreground. */
  cornerColor: hex.optional(),
  cornerStyle: z.enum(['square', 'rounded', 'dots', 'dot', 'extra-rounded']).optional(),
  dotStyle: z.enum(['square', 'rounded', 'dots', 'classy']).optional(),
  /** The line under the code ("Scan for menu"). None = no line. */
  frameText: z.string().trim().min(1).max(24).optional(),
});

export type QrConfig = z.infer<typeof qrConfigSchema>;
