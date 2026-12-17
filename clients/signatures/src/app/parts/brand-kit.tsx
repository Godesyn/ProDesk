/** Choosing the colours: the brand's, a ready-made set, or typed in by hand. */
import { useMemo, useState, type ReactNode } from 'react';
import { Plus } from '@shared/components/icons';
import { contrast, inkOn, READABLE, readable } from '@server/lib/colour';
import type { SignatureContent } from '@server/modules/signatures/content';
import { FONT_OPTIONS } from '@shared/signatures';
import { Note } from '@shared/components/prodesk/page';
import { Btn, Chip, Modal } from '@shared/components/prodesk/ui';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { COLOUR_FIELDS, COLOUR_SETS, coloursInLogo } from './colours';
import { ColourField } from './pieces';
import { valueOf } from './studio';

/** What a set of colours changes. */
export const KIT_FIELDS = [...COLOUR_FIELDS, 'fontFamily'] as const;

export const fontName = (fontFamily: string) =>
  FONT_OPTIONS.find((f) => f.value === fontFamily)?.label ?? fontFamily.split(',')[0]!.replace(/["']/g, '');

const sameKit = (a: SignatureContent, b: SignatureContent) => KIT_FIELDS.every((field) => valueOf(a, field) === valueOf(b, field));

export function BrandKitList({
  content,
  brand,
  onBrand,
  onSet,
}: {
  content: SignatureContent;
  /** The brand's own look: its name, where it's kept, and its colours. */
  brand: { name: string; from: string; content: SignatureContent };
  onBrand: () => void;
  onSet: (colours: SignatureContent) => void;
}) {
  const [custom, setCustom] = useState(false);
  const isBrand = sameKit(content, brand.content);
  const set = COLOUR_SETS.find((s) => sameKit(content, { ...content, ...s.colours }));
  const own = !isBrand && !set;
  return (
    <>
      <ul className="space-y-2">
        <Kit
          name={brand.name}
          sub={`${fontName(valueOf(brand.content, 'fontFamily'))} · ${brand.from}`}
          colours={[valueOf(brand.content, 'primaryColor'), valueOf(brand.content, 'secondaryColor')]}
          on={isBrand}
          onApply={onBrand}
        />
        {COLOUR_SETS.map((s) => (
          <Kit
            key={s.name}
            name={s.name}
            sub={s.font}
            colours={[s.colours.primaryColor!, s.colours.secondaryColor!]}
            on={s === set && !isBrand}
            onApply={() => onSet(s.colours)}
          />
        ))}
        <Kit
          name="Custom colours"
          sub="Enter hex codes or pull them from your logo"
          colours={own ? [valueOf(content, 'primaryColor'), valueOf(content, 'secondaryColor')] : undefined}
          on={own}
          onApply={() => setCustom(true)}
          button={own ? 'Change' : <Plus className="h-4 w-4" aria-label="Choose your own colours" />}
        />
      </ul>
      {custom && (
        <CustomColours
          content={content}
          onClose={() => setCustom(false)}
          onSave={(colours) => {
            onSet(colours);
            setCustom(false);
          }}
        />
      )}
    </>
  );
}

function Kit({ name, sub, colours, on, onApply, button }: {
  name: string;
  sub: string;
  colours?: string[];
  on: boolean;
  onApply: () => void;
  button?: ReactNode;
}) {
  return (
    <li className={cn('flex items-center gap-3 rounded-[12px] border bg-white p-3', on ? 'border-[var(--app)]' : 'border-[#e2e4e5]')}>
      <span aria-hidden className="flex h-10 w-10 shrink-0 overflow-hidden rounded-[8px] border border-[#e2e4e5]">
        {(colours ?? ['#e6dff2', '#b9a3dd']).map((colour, i) => (
          <span key={i} className="flex-1" style={{ background: colour }} />
        ))}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium leading-5">{name}</p>
        <p className="text-[12px] leading-4 text-[#6c7272]">{sub}</p>
      </div>
      {on && <Chip tone="green">Selected</Chip>}
      {(!on || button) && (
        <Btn look="outline" onClick={onApply}>
          {button ?? 'Apply'}
        </Btn>
      )}
    </li>
  );
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function CustomColours({ content, onClose, onSave }: { content: SignatureContent; onClose: () => void; onSave: (colours: SignatureContent) => void }) {
  const template = valueOf(content, 'template');
  const card = template === 'imagecard' || template === 'brandedcard' || template === 'hub';
  const [colours, setColours] = useState(() => ({
    primaryColor: valueOf(content, 'primaryColor'),
    secondaryColor: valueOf(content, 'secondaryColor'),
    textColor: content.textColor ?? '#111827',
    backgroundColor: content.backgroundColor ?? '#ffffff',
    barColor: valueOf(content, 'barColor'),
    barTextColor: valueOf(content, 'barTextColor'),
  }));
  const [looking, setLooking] = useState(false);
  const put = (part: Partial<typeof colours>) => setColours((now) => ({ ...now, ...part }));
  const all = Object.values(colours).every((c) => HEX.test(c));

  const hard = useMemo(() => {
    if (!all) return null;
    const pairs = [
      { what: 'Text', field: 'textColor', on: colours.backgroundColor },
      ...(card ? [{ what: 'Text on the card', field: 'barTextColor', on: colours.barColor } as const] : []),
      // "Bold" puts white words on it; the others use it for words.
      { what: 'Your main colour', field: 'primaryColor', on: template === 'bold' ? '#ffffff' : colours.backgroundColor },
    ] as const;
    return (
      pairs
        .map((p) => ({ ...p, ink: colours[p.field], ratio: contrast(colours[p.field], p.on) }))
        .filter((p) => p.ratio < READABLE)
        .sort((a, b) => a.ratio - b.ratio)[0] ?? null
    );
  }, [all, card, colours, template]);

  const fromLogo = async () => {
    setLooking(true);
    try {
      const found = await coloursInLogo(content.logoUrl!);
      if (!found) throw new Error('Your logo is only white or black, so there’s no colour to take from it.');
      put({ primaryColor: found.primary, secondaryColor: found.accent, barColor: found.primary, barTextColor: inkOn(found.primary) });
    } catch (e) {
      toastError(e instanceof Error && e.message.startsWith('Your logo') ? e : new Error('We couldn’t read the colours in your logo. Type them in instead.'));
    } finally {
      setLooking(false);
    }
  };
  const save = () => {
    const { textColor, backgroundColor, barColor, barTextColor, ...brand } = colours;
    onSave({
      ...brand,
      // Black on white is what every template does by itself, also in someone's dark mode.
      textColor: textColor.toLowerCase() === '#111827' ? null : textColor,
      backgroundColor: backgroundColor.toLowerCase() === '#ffffff' ? null : backgroundColor,
      ...(card ? { barColor, barTextColor } : { barColor: brand.primaryColor, barTextColor: inkOn(brand.primaryColor) }),
    });
  };

  const suggestion = hard && readable(hard.ink, hard.on);
  return (
    <Modal title="Custom colours" onClose={onClose} className="max-w-[460px]">
      <div className="p-5">
        <p className="mb-4 text-[13px] leading-5 text-[#5b6060]">Used for your name, links, buttons and lines.</p>
        <div className="grid grid-cols-2 gap-4">
          <ColourField label="Primary" value={colours.primaryColor} onChange={(primaryColor) => put({ primaryColor })} />
          <ColourField label="Accent" value={colours.secondaryColor} onChange={(secondaryColor) => put({ secondaryColor })} />
          <ColourField label="Text" value={colours.textColor} onChange={(textColor) => put({ textColor })} />
          <ColourField label="Background" value={colours.backgroundColor} onChange={(backgroundColor) => put({ backgroundColor })} />
          {card && <ColourField label="Colour bar" value={colours.barColor} onChange={(barColor) => put({ barColor })} />}
          {card && <ColourField label="Text on the bar" value={colours.barTextColor} onChange={(barTextColor) => put({ barTextColor })} />}
        </div>
        {hard && (
          <Note tone="amber" className="mt-4" title={`${hard.what} is hard to read`}>
            {hard.ink.toUpperCase()} on {hard.on.toUpperCase()} is {hard.ratio.toFixed(1)}:1. Aim for {READABLE}:1. Try {suggestion!.toUpperCase()}.
          </Note>
        )}
        {content.logoUrl && (
          <Btn look="outline" className="mt-4 w-full" disabled={looking} onClick={() => void fromLogo()}>
            {looking ? 'Looking…' : 'Pull colours from my logo'}
          </Btn>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2 max-md:flex-col-reverse">
          {hard ? (
            <>
              <Btn look="outline" className="max-md:h-11" onClick={save}>
                Keep my colour
              </Btn>
              <Btn look="app" className="max-md:h-11" onClick={() => put({ [hard.field]: suggestion! })}>
                Use {suggestion!.toUpperCase()} instead
              </Btn>
            </>
          ) : (
            <>
              <Btn look="outline" className="max-md:h-11" onClick={onClose}>
                Cancel
              </Btn>
              <Btn look="app" className="max-md:h-11" disabled={!all} onClick={save}>
                Save colours
              </Btn>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
