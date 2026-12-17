import { toast } from 'sonner';
import { toastError } from '@shared/lib/errors';
import { saveFile } from '@shared/lib/files';
import { qrFile, type QrConfig } from '@shared/components/prodesk/code-qr';
import { shortDisplay, shortUrl } from '../format';

export async function copyLink(slug: string) {
  try {
    await navigator.clipboard.writeText(shortUrl(slug));
    toast.success(`Copied ${shortDisplay(slug)}`);
  } catch {
    toast.error('Your browser didn’t let us copy. Press and hold the link instead.');
  }
}

export async function downloadQr(slug: string, config: QrConfig | null, type: 'png' | 'svg') {
  try {
    saveFile(await qrFile(slug, config, type));
  } catch (e) {
    toastError(e);
  }
}

/** The phone's own share sheet, with the picture in it where that's allowed. */
export async function shareQr(slug: string, config: QrConfig | null) {
  const file = await qrFile(slug, config, 'png');
  const withPicture = { files: [file], text: shortUrl(slug) };
  if (!navigator.share) return copyLink(slug);
  try {
    await navigator.share(navigator.canShare?.(withPicture) ? withPicture : { url: shortUrl(slug) });
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toastError(e);
  }
}
