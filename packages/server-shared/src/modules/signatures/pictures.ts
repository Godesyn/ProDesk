/** Photos, logos and banners: small, hosted by us, and in a format every email app shows. */
import { TRPCError } from '@trpc/server';
import sharp from 'sharp';
import { z } from 'zod';
import type { DB } from '../../db/index.js';
import { env } from '../../lib/env.js';
import { BOT_USER_AGENT, vetUrl } from '../../lib/safe-url.js';
import { recordBrandAsset } from '../locker/record.js';
import { PICTURE_MAX } from './checks.js';
import { storagePut } from './storage.js';

const TYPES = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif' } as const;

export const pictureInput = z.object({
  filename: z.string().trim().min(1).max(160),
  // Base64 is a third bigger than the file.
  base64: z.string().max(Math.ceil(PICTURE_MAX * 1.4), 'That picture is too large — 200 KB at most.'),
});

/** `uploadedBy` null = someone using their install link. */
export async function savePicture(db: DB, brandId: string, { filename, base64 }: z.infer<typeof pictureInput>, uploadedBy: string | null) {
  const file = Buffer.from(base64, 'base64');
  // What the file is, not what its name says it is.
  const { format, width, height } = await sharp(file).metadata().catch(() => ({ format: undefined, width: undefined, height: undefined }));
  if (!format || !(format in TYPES)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use a PNG, JPG or GIF. Outlook can’t show other kinds.' });
  }
  if (file.length > PICTURE_MAX) throw new TRPCError({ code: 'BAD_REQUEST', message: 'That picture is too large — 200 KB at most.' });
  const type = TYPES[format as keyof typeof TYPES];
  const name = `${filename.replace(/\.[^.]*$/, '').replace(/[^\w-]+/g, '-').slice(0, 60) || 'picture'}.${format === 'jpeg' ? 'jpg' : format}`;
  const { key, url } = await storagePut(brandId, name, file, type);
  if (uploadedBy) {
    await recordBrandAsset(db, {
      brandId,
      url,
      name: filename,
      uploadedBy,
      size: file.length,
      type: 'image',
      category: 'signature',
      note: 'Uploaded as an email-signature asset',
      sourceType: 'signatureAsset',
      sourceId: key,
    }).catch((err: unknown) => console.error('[sigkitt] locker copy failed', err));
  }
  return { key, url, width: width ?? null, height: height ?? null };
}

/** Bytes, or null when the picture can't be opened. Stops counting well past the limit. */
export async function pictureSize(address: string): Promise<number | null> {
  try {
    // Our own storage is the one address allowed to be on our side of the fence.
    const ours = new URL(address).origin === new URL(env.SUPABASE_URL).origin;
    const url = ours ? new URL(address) : (await vetUrl(address)).url;
    if (!url) return null;
    const response = await fetch(url, { redirect: ours ? 'follow' : 'manual', signal: AbortSignal.timeout(5_000), headers: { 'user-agent': BOT_USER_AGENT } });
    if (!response.ok || !response.body) return null;
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > PICTURE_MAX * 10) break;
    }
    return size;
  } catch {
    return null;
  }
}
