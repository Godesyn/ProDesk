/** Getting a picture ready for email before it's uploaded. */
import { PICTURE_MAX } from '@server/modules/signatures/checks';

export type PictureKind = 'photo' | 'logo' | 'banner';

/** What each is drawn at, doubled so it's sharp on a phone. */
const BOX: Record<PictureKind, { width: number; height: number }> = {
  photo: { width: 400, height: 400 },
  logo: { width: 480, height: 480 },
  banner: { width: 1200, height: 400 },
};

/** Email apps show these. A GIF is left as it is, or it would stop moving. */
const SHOWN = ['image/png', 'image/jpeg', 'image/gif'];

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
export const pictureWeight = size;

/** Why it can't go in as it is. Null = it can. */
export function pictureIssue(file: File): { title: string; text: string } | null {
  const name = file.name.length > 34 ? `${file.name.slice(0, 20)}…${file.name.slice(-12)}` : file.name;
  const shown = SHOWN.includes(file.type);
  if (shown && file.size <= PICTURE_MAX) return null;
  const heic = /\.hei[cf]$/i.test(file.name);
  return {
    title: file.size > PICTURE_MAX ? `${name} is ${size(file.size)}` : `${name} won’t show in every email app`,
    text: [
      file.size > PICTURE_MAX && 'Email apps block or strip images over 200 KB.',
      !shown && `${heic ? 'HEIC' : 'This kind of picture'} won’t show in Outlook.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

async function read(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Some browsers only open a few kinds that way (HEIC in Safari, SVG everywhere).
    const url = URL.createObjectURL(file);
    try {
      const image = Object.assign(new Image(), { src: url });
      await image.decode();
      return image;
    } catch {
      throw new Error('We couldn’t open that picture. Save it as a PNG or JPG and try again.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('We couldn’t convert that picture.'))), type, quality));

/** Does any part of it show what's behind? Then it has to stay a PNG. */
function seeThrough(canvas: HTMLCanvasElement): boolean {
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) return true;
  return false;
}

/** The same picture, small enough and in a kind every email app shows. Photos are cut square around the middle. */
export async function shrinkPicture(file: File, kind: PictureKind): Promise<File> {
  const picture = await read(file);
  const natural = 'naturalWidth' in picture ? { w: picture.naturalWidth, h: picture.naturalHeight } : { w: picture.width, h: picture.height };
  if (!natural.w || !natural.h) throw new Error('We couldn’t open that picture. Save it as a PNG or JPG and try again.');
  const side = Math.min(natural.w, natural.h);
  const cut = kind === 'photo' ? { w: side, h: side } : natural;
  const from = { x: (natural.w - cut.w) / 2, y: kind === 'photo' ? Math.min((natural.h - cut.h) / 2, natural.h * 0.1) : 0 };
  const name = file.name.replace(/\.[^.]+$/, '') || 'picture';
  let fit = Math.min(1, BOX[kind].width / cut.w, BOX[kind].height / cut.h);

  for (let tries = 0; tries < 6; tries++, fit *= 0.75) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cut.w * fit));
    canvas.height = Math.max(1, Math.round(cut.h * fit));
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, from.x, from.y, cut.w, cut.h, 0, 0, canvas.width, canvas.height);
    // A JPG can't be see-through: a logo, or a person cut out of their background, would turn black.
    const clear = seeThrough(canvas);
    if (clear || kind !== 'photo') {
      const png = await toBlob(canvas, 'image/png');
      if (png.size <= PICTURE_MAX) return new File([png], `${name}.png`, { type: 'image/png' });
      if (clear) continue;
    }
    for (const quality of [0.86, 0.74, 0.6]) {
      const jpg = await toBlob(canvas, 'image/jpeg', quality);
      if (jpg.size <= PICTURE_MAX) return new File([jpg], `${name}.jpg`, { type: 'image/jpeg' });
    }
  }
  throw new Error('We couldn’t get that picture under 200 KB. Try a simpler one.');
}

/** As the server takes it: base64 without the "data:" start. */
export const toUpload = (file: File) =>
  new Promise<{ filename: string; base64: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ filename: file.name, base64: String(reader.result).split(',')[1] ?? '' });
    reader.onerror = () => reject(new Error('We couldn’t open that picture.'));
    reader.readAsDataURL(file);
  });
