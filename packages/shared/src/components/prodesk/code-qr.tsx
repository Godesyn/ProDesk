import { useEffect, useState } from 'react';
import QRCodeStyling from 'qr-code-styling';
import type { QrConfig } from '@server/modules/short-links/qr-config';
import { QR_INK, QR_LOGO_DEFAULT, QR_PAPER } from '@server/modules/short-links/qr-scan';
import { redirectorUrl } from '../../lib/origins';

export type { QrConfig };

/** `?qr=1` is how the redirector tells a scan from a click. */
export const codeScanUrl = (slug: string) => redirectorUrl(`/${slug}?qr=1`);

/** Units of the drawn code, whatever size it's shown or saved at. */
const SIDE = 1000;
/** The empty edge phones need around a code: about four of its squares. */
const QUIET = 100;
/** Height of the strip with the words under the code. */
const BAND = 190;

/** Once per address: a list of forty codes shouldn't fetch the same logo forty times. */
const logos = new Map<string, Promise<string | null>>();

/** As data, so it's inside the file people download. Null when it can't be read. */
function logoData(url: string): Promise<string | null> {
  let logo = logos.get(url);
  if (!logo) {
    logo = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => {
        logos.delete(url); // it may load next time
        return null;
      });
    logos.set(url, logo);
  }
  return logo;
}

const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A brand's code in its saved style, as one SVG. What's on screen, the SVG
 * download and the PNG are all this same drawing. `bare` is the code alone,
 * edge to edge, for small pictures on a white page.
 */
export async function drawQr(slug: string, config: QrConfig = {}, bare = false): Promise<string> {
  const ink = config.foregroundColor ?? QR_INK;
  const paper = config.backgroundColor ?? QR_PAPER;
  const eyes = config.cornerColor ?? ink;
  const corners = config.cornerStyle === 'rounded' ? 'extra-rounded' : (config.cornerStyle ?? 'square');
  const logo = config.logoUrl ? await logoData(config.logoUrl) : null;

  const qr = new QRCodeStyling({
    width: SIDE,
    height: SIDE,
    type: 'svg',
    data: codeScanUrl(slug),
    margin: bare ? 0 : QUIET,
    // H survives losing 30% of the code, which is what a logo in the middle does to it.
    qrOptions: { errorCorrectionLevel: logo ? 'H' : 'M' },
    dotsOptions: { color: ink, type: config.dotStyle ?? 'square' },
    cornersSquareOptions: { color: eyes, type: corners },
    cornersDotOptions: { color: eyes, type: corners === 'square' ? 'square' : 'dot' },
    backgroundOptions: { color: paper },
    ...(logo && {
      image: logo,
      // The library takes a share of what H can lose, not of the whole code.
      imageOptions: { margin: 12, imageSize: (config.logoSize ?? QR_LOGO_DEFAULT) / 100 / 0.3, saveAsBlob: false },
    }),
  });
  const file = (await qr.getRawData('svg')) as Blob;
  const code = (await file.text()).replace(/^<\?xml[^>]*>\s*/, '');
  const label = bare ? undefined : config.frameText;
  if (!label) return code;

  const size = Math.min(96, 1500 / label.length);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIDE}" height="${SIDE + BAND}" viewBox="0 0 ${SIDE} ${SIDE + BAND}">`,
    `<rect width="${SIDE}" height="${SIDE + BAND}" rx="64" fill="${ink}"/>`,
    `<rect x="24" y="24" width="${SIDE - 48}" height="${SIDE - 24}" rx="44" fill="${paper}"/>`,
    `<svg x="24" y="24" width="${SIDE - 48}" height="${SIDE - 48}" viewBox="0 0 ${SIDE} ${SIDE}">${code}</svg>`,
    `<text x="${SIDE / 2}" y="${SIDE + BAND / 2 + size * 0.34}" text-anchor="middle" font-family="Inter, Helvetica, Arial, sans-serif" font-weight="600" font-size="${size}" fill="${paper}">${escapeXml(label)}</text>`,
    '</svg>',
  ].join('');
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A brand's own code, in the style they saved for it. `size` is its width. */
export function CodeQr({
  slug,
  config,
  size,
  bare,
  className,
}: {
  slug: string;
  config?: QrConfig | null;
  size: number;
  bare?: boolean;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const style = JSON.stringify(config ?? {});
  useEffect(() => {
    let current = true;
    void drawQr(slug, JSON.parse(style) as QrConfig, bare).then((svg) => current && setSrc(svgUrl(svg)));
    return () => {
      current = false;
    };
  }, [slug, style, bare]);

  const height = !bare && config?.frameText ? (size * (SIDE + BAND)) / SIDE : size;
  return src ? (
    <img src={src} alt={`QR code for ${slug}`} width={size} height={height} className={className} />
  ) : (
    <span aria-hidden className={className} style={{ display: 'block', width: size, height }} />
  );
}

/** Big enough to print 17 cm wide at 300 dots per inch. */
const PNG_WIDTH = 2000;

async function toPng(svg: string): Promise<Blob> {
  const image = new Image();
  image.src = svgUrl(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = PNG_WIDTH;
  canvas.height = Math.round((PNG_WIDTH * image.naturalHeight) / image.naturalWidth);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t make the picture.'))), 'image/png'),
  );
}

export async function qrFile(slug: string, config: QrConfig | null | undefined, type: 'png' | 'svg'): Promise<File> {
  const svg = await drawQr(slug, config ?? {});
  const blob = type === 'svg' ? new Blob([svg], { type: 'image/svg+xml' }) : await toPng(svg);
  return new File([blob], `${slug}-qr.${type}`, { type: blob.type });
}
