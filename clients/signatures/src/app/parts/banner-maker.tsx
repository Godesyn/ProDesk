/** A banner from a few words, in the brand's colours, for whoever has no picture to hand. */
import { useEffect, useRef, useState } from 'react';
import { contrast } from '@server/lib/colour';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { Text } from '@shared/components/prodesk/page';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { ColourField } from './pieces';

const W = 1200;
const H = 240;
const EDGE = 64;

type Layout = 'left' | 'centre';
interface Words {
  title: string;
  sub: string;
  button: string;
  colour: string;
  layout: Layout;
}

const inkOn = (colour: string) => (contrast('#ffffff', colour) >= 4 ? '#ffffff' : '#16181a');

/** The biggest size, down from `from`, at which it fits on one line. */
function fit(pen: CanvasRenderingContext2D, text: string, weight: number, from: number, width: number): number {
  for (let size = from; size > 24; size -= 2) {
    pen.font = `${weight} ${size}px Inter, "Segoe UI", Arial, sans-serif`;
    if (pen.measureText(text).width <= width) return size;
  }
  return 24;
}

function draw(canvas: HTMLCanvasElement, { title, sub, button, colour, layout }: Words) {
  const pen = canvas.getContext('2d')!;
  const ink = inkOn(colour);
  pen.fillStyle = colour;
  pen.fillRect(0, 0, W, H);
  // Two soft circles, so it isn't a plain slab of colour.
  pen.fillStyle = ink;
  for (const [x, y, r, see] of [
    [W - 70, -30, 210, 0.07],
    [W - 250, H + 60, 160, 0.05],
  ] as const) {
    pen.globalAlpha = see;
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fill();
  }
  pen.globalAlpha = 1;
  pen.textBaseline = 'alphabetic';

  const centred = layout === 'centre';
  pen.font = '600 30px Inter, "Segoe UI", Arial, sans-serif';
  const buttonWidth = button ? pen.measureText(button).width + 64 : 0;
  const room = W - EDGE * 2 - (buttonWidth && !centred ? buttonWidth + 40 : 0);
  const x = centred ? W / 2 : EDGE;
  pen.textAlign = centred ? 'center' : 'left';

  const big = fit(pen, title, 700, centred && button ? 62 : 74, room);
  const small = sub ? fit(pen, sub, 400, 32, room) : 0;
  const gap = 16;
  const rowButton = centred && button ? 60 + 20 : 0;
  let y = (H - (big * 0.74 + (small ? gap + small : 0) + rowButton)) / 2 + big * 0.74;
  pen.fillStyle = ink;
  pen.font = `700 ${big}px Inter, "Segoe UI", Arial, sans-serif`;
  pen.fillText(title, x, y);
  if (small) {
    y += gap + small * 0.86;
    pen.globalAlpha = 0.86;
    pen.font = `400 ${small}px Inter, "Segoe UI", Arial, sans-serif`;
    pen.fillText(sub, x, y);
    pen.globalAlpha = 1;
  }
  if (!button) return;
  const left = centred ? (W - buttonWidth) / 2 : W - EDGE - buttonWidth;
  const top = centred ? y + 22 : (H - 68) / 2;
  const tall = centred ? 58 : 68;
  pen.beginPath();
  pen.roundRect(left, top, buttonWidth, tall, tall / 2);
  pen.fill();
  pen.fillStyle = colour;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = '600 30px Inter, "Segoe UI", Arial, sans-serif';
  pen.fillText(button, left + buttonWidth / 2, top + tall / 2 + 2);
}

export function BannerMaker({
  name,
  colours,
  onMade,
  onClose,
}: {
  /** What the campaign is called so far: usually also what the banner says. */
  name: string;
  /** The brand's, first one used first. */
  colours: string[];
  onMade: (file: File) => Promise<void>;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<Words>({ title: name, sub: '', button: 'Find out more', colour: colours[0] ?? '#1f2937', layout: 'left' });
  const put = (part: Partial<Words>) => setWords((now) => ({ ...now, ...part }));
  useEffect(() => {
    const again = () => canvas.current && draw(canvas.current, words);
    again();
    // The first time, its font may still be on its way.
    void document.fonts.load('700 40px Inter').then(again, () => {});
  }, [words]);

  const use = () => {
    setBusy(true);
    canvas.current!.toBlob(async (blob) => {
      try {
        if (!blob) throw new Error('We couldn’t make that banner. Try again.');
        await onMade(new File([blob], `${words.title.trim() || 'banner'}.png`, { type: 'image/png' }));
        onClose();
      } catch (e) {
        toastError(e);
        setBusy(false);
      }
    }, 'image/png');
  };

  return (
    <Modal title="Make a banner" onClose={onClose} className="max-w-[640px]" focusFirst="input">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (words.title.trim()) use();
        }}
      >
        <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Banner: ${[words.title, words.sub, words.button].filter(Boolean).join(', ')}`} className="block w-full rounded-[8px]" />
        <Text label="What it says" maxLength={60} value={words.title} placeholder="Our spring menu is here" onChange={(e) => put({ title: e.target.value })} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Text label="Smaller line (optional)" maxLength={80} value={words.sub} placeholder="Bookings open now" onChange={(e) => put({ sub: e.target.value })} />
          <Text label="Button (optional)" maxLength={24} value={words.button} onChange={(e) => put({ button: e.target.value })} />
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <ColourField label="Colour" value={words.colour} onChange={(colour) => put({ colour })} />
          {colours.length > 1 && (
            <div className="flex gap-1.5 pb-0.5">
              {colours.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Use ${c}`}
                  aria-pressed={c === words.colour}
                  onClick={() => put({ colour: c })}
                  className={cn('h-9 w-9 rounded-full border-2 border-white outline-none focus-visible:ring-2 focus-visible:ring-[#121414]', c === words.colour && 'ring-2 ring-[var(--app)]')}
                  style={{ background: c }}
                />
              ))}
            </div>
          )}
          <div className="flex gap-1.5" role="group" aria-label="Words">
            {(['left', 'centre'] as const).map((layout) => (
              <Btn key={layout} look="outline" aria-pressed={words.layout === layout} className={cn('h-10', words.layout === layout && 'border-[var(--app)] bg-[var(--app-pale)]')} onClick={() => put({ layout })}>
                {layout === 'left' ? 'Words on the left' : 'In the middle'}
              </Btn>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" disabled={busy || !words.title.trim()}>
            {busy ? 'Adding…' : 'Use this banner'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
