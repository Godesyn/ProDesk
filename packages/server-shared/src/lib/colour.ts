/** Sums on #rrggbb colours. Pure; shared with the screens. */

const channels = (colour: string) => {
  const hex = colour.slice(1);
  const full = hex.length < 6 ? [...hex.slice(0, 3)].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

/** 0 (black) to 1 (white), as bright as an eye finds it. */
export function luminance(colour: string): number {
  const [r, g, b] = channels(colour).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG contrast of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** `share` of `a`, the rest of `b`. */
export function mix(a: string, b: string, share: number): string {
  const [from, to] = [channels(a), channels(b)];
  return `#${from.map((c, i) => Math.round(c * share + to[i]! * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

/** What small text needs to be comfortable. */
export const READABLE = 4.5;

/** Black or white, whichever reads better on `paper`. */
export const inkOn = (paper: string) => (contrast('#ffffff', paper) >= contrast('#111827', paper) ? '#ffffff' : '#111827');

/** The nearest shade of `ink` that reads on `paper`: the same colour, only darker or lighter. */
export function readable(ink: string, paper: string, enough = READABLE): string {
  if (contrast(ink, paper) >= enough) return ink;
  const towards = luminance(paper) > 0.18 ? '#000000' : '#ffffff';
  for (let share = 0.95; share > 0; share -= 0.05) {
    const shade = mix(ink, towards, share);
    if (contrast(shade, paper) >= enough) return shade;
  }
  return towards;
}
