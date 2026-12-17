/** Ready-made colours, and finding a brand's own in its logo. */
import { contrast, inkOn, luminance } from '@server/lib/colour';
import type { SignatureContent } from '@server/modules/signatures/content';

type Colours = Pick<SignatureContent, 'primaryColor' | 'secondaryColor' | 'textColor' | 'backgroundColor' | 'barColor' | 'barTextColor' | 'fontFamily'>;

export const COLOUR_FIELDS = ['primaryColor', 'secondaryColor', 'textColor', 'backgroundColor', 'barColor', 'barTextColor'] as const;

/** A set brings its font along, and colours the card and bar in the templates that have one. */
const set = (primaryColor: string, secondaryColor: string, fontFamily: string): Colours => ({
  primaryColor,
  secondaryColor,
  fontFamily,
  textColor: null,
  backgroundColor: null,
  barColor: primaryColor,
  barTextColor: inkOn(primaryColor),
});

export const COLOUR_SETS: { name: string; font: string; colours: Colours }[] = [
  { name: 'Tech Blue', font: 'Arial', colours: set('#2563eb', '#7c3aed', 'Arial, Helvetica, sans-serif') },
  { name: 'Eco Green', font: 'Verdana', colours: set('#059669', '#d97706', 'Verdana, Geneva, sans-serif') },
  { name: 'Corporate Slate', font: 'Trebuchet MS', colours: set('#334155', '#0ea5e9', "'Trebuchet MS', sans-serif") },
  { name: 'Warm Amber', font: 'Georgia', colours: set('#b45309', '#4a7c59', 'Georgia, serif') },
];

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');

/** The two colours a logo is mostly made of, leaving out white, black and grey unless there's nothing else. */
export async function coloursInLogo(url: string): Promise<{ primary: string; accent: string } | null> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  const fit = Math.min(1, 96 / Math.max(image.naturalWidth || 96, image.naturalHeight || 96));
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 96) * fit));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 96) * fit));
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);

  const found = new Map<number, { r: number; g: number; b: number; n: number; weight: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    if (a < 160) continue;
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    const nearWhite = Math.min(r, g, b) > 235;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = found.get(key) ?? { r: 0, g: 0, b: 0, n: 0, weight: 0 };
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bin.n += 1;
    // A small coloured mark says more about a brand than a big grey word.
    bin.weight += nearWhite ? 0.01 : spread > 40 ? 1 : 0.15;
    found.set(key, bin);
  }
  const colours = [...found.values()]
    .sort((a, b) => b.weight - a.weight)
    .map((c) => `#${hex(c.r / c.n)}${hex(c.g / c.n)}${hex(c.b / c.n)}`)
    .filter((c) => luminance(c) < 0.85);
  const [primary] = colours;
  if (!primary) return null;
  return { primary, accent: colours.find((c) => contrast(c, primary) > 1.6) ?? primary };
}
