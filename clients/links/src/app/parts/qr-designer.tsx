import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImagePlus, Trash2 } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { toastError } from '@shared/lib/errors';
import { StorageBucket } from '@shared/lib/storage-buckets';
import { uploadFile } from '@shared/lib/storage';
import { ColorPicker } from '@shared/components/ui/color-picker';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { Btn, CARD, IconBtn, Modal } from '@shared/components/prodesk/ui';
import { QR_CONTRAST_GOOD, QR_CONTRAST_MIN, QR_INK, QR_LOGO_DEFAULT, QR_LOGO_MAX, QR_PAPER, qrRisks } from '@server/modules/short-links/qr-scan';
import { useAddey } from '../addey';
import { shortDisplay } from '../format';
import { downloadQr } from './actions';
import { QR_COLOURS, QR_FRAMES, QR_STYLES } from './qr-choices';
import { NOTE_LINK, Note, Text } from '@shared/components/prodesk/page';

type CornerStyle = NonNullable<QrConfig['cornerStyle']>;

const CORNERS: { id: CornerStyle; name: string }[] = [
  { id: 'square', name: 'Squares' },
  { id: 'dot', name: 'Dots' },
  { id: 'rounded', name: 'Rounded' },
];
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const LOGO_MAX_MB = 2;

/** The same corner was saved under several names over the years. */
const cornerOf = (config: QrConfig): CornerStyle =>
  config.cornerStyle === 'extra-rounded' ? 'rounded' : config.cornerStyle === 'dots' ? 'dot' : (config.cornerStyle ?? 'square');

/**
 * The code as it will print, and both downloads. `unsaved` holds the downloads
 * back: a code printed before its short link exists would open nothing.
 */
export function QrPreview({ slug, config, unsaved, className }: { slug: string; config: QrConfig; unsaved?: boolean; className?: string }) {
  return (
    <div className={className}>
      <div className="grid place-items-center rounded-[12px] bg-[#f5f6f6] p-5">
        <CodeQr slug={slug} config={config} size={176} className="rounded-[8px]" />
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {(['png', 'svg'] as const).map((type) => (
          <Btn key={type} look="outline" disabled={unsaved} onClick={() => void downloadQr(slug, config, type)}>
            {type.toUpperCase()}
          </Btn>
        ))}
      </div>
    </div>
  );
}

/** Every choice about how a code looks, with a warning when phones would struggle. */
export function QrDesigner({ value, onChange }: { value: QrConfig; onChange: (config: QrConfig) => void }) {
  const set = (part: Partial<QrConfig>) => onChange({ ...value, ...part });
  const ink = value.foregroundColor ?? QR_INK;
  const eyes = value.cornerColor ?? ink;
  const frame = value.frameText;
  const [ownWords, setOwnWords] = useState(!!frame && !QR_FRAMES.includes(frame));

  return (
    <div className="space-y-4">
      <Risks config={value} onChange={onChange} />
      <DotStylePick value={value} onChange={onChange} />
      <Group label="Colour">
        {QR_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={eyes.toLowerCase() === c}
            onClick={() => set({ cornerColor: c })}
            className="grid h-9 w-9 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:h-8 md:w-8"
          >
            <span
              className={cn('h-6 w-6 rounded-full', eyes.toLowerCase() === c && 'ring-2 ring-[#121414] ring-offset-2')}
              style={{ background: c }}
            />
          </button>
        ))}
      </Group>
      <details className="group rounded-[8px] border border-[#e2e4e5]">
        <summary className="flex min-h-10 cursor-pointer list-none items-center px-3 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
          <span className="group-open:hidden">More colours…</span>
          <span className="hidden group-open:inline">Your own colours</span>
        </summary>
        <div className="space-y-2 border-t border-[#eceeee] p-3 text-[12.5px]">
          <Colour label="Corners" value={eyes} onChange={(cornerColor) => set({ cornerColor })} />
          <Colour label="Dots" value={ink} onChange={(foregroundColor) => set({ foregroundColor, cornerColor: eyes })} />
          <Colour label="Background" value={value.backgroundColor ?? QR_PAPER} onChange={(backgroundColor) => set({ backgroundColor })} />
        </div>
      </details>
      <Group label="Corners">
        {CORNERS.map((c) => (
          <Option key={c.id} on={cornerOf(value) === c.id} onClick={() => set({ cornerStyle: c.id })}>
            {c.name}
          </Option>
        ))}
      </Group>
      <div>
        <Group label="Frame & call to action">
          {QR_FRAMES.map((words) => (
            <Option
              key={words}
              on={!ownWords && frame === words}
              onClick={() => {
                setOwnWords(false);
                set({ frameText: words });
              }}
            >
              {words}
            </Option>
          ))}
          <Option on={ownWords} onClick={() => setOwnWords(true)}>
            Your words
          </Option>
          <Option
            on={!ownWords && !frame}
            onClick={() => {
              setOwnWords(false);
              set({ frameText: undefined });
            }}
          >
            None
          </Option>
        </Group>
        {ownWords && (
          <Text
            className="mt-2.5"
            label="Words under the code"
            autoFocus
            value={frame ?? ''}
            maxLength={24}
            onChange={(e) => set({ frameText: e.target.value.trimStart() || undefined })}
            placeholder="Book a table"
          />
        )}
      </div>
      <Logo config={value} onChange={set} />
    </div>
  );
}

/** The one choice people make most, on its own. */
export function DotStylePick({ value, onChange }: { value: QrConfig; onChange: (config: QrConfig) => void }) {
  return (
    <Group label="Style">
      {QR_STYLES.map((s) => (
        <Option key={s.id} on={(value.dotStyle ?? 'square') === s.id} onClick={() => onChange({ ...value, dotStyle: s.id })}>
          {s.name}
        </Option>
      ))}
    </Group>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-[12.5px] font-medium leading-4">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Option({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'h-9 rounded-[7px] border px-3 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-1 md:h-8',
        on ? 'border-[#2fbdf5] bg-[#eaf7fe] text-[#0b5c82]' : 'border-[#dcdfe0] text-[#4b4f4f] hover:bg-[#f5f6f6]',
      )}
    >
      {children}
    </button>
  );
}

/** Saved only once it's a whole colour: the picker's box hands over "#12" while you type. */
function Colour({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="flex items-center justify-between gap-3">
      {label}
      <ColorPicker
        value={draft}
        ariaLabel={`${label} colour`}
        presets={[...QR_COLOURS, '#ffffff', '#fff7ec', '#f1f9fd', '#000000']}
        onChange={(hex) => {
          setDraft(hex);
          if (/^#[0-9a-f]{6}$/i.test(hex)) onChange(hex);
        }}
      />
    </div>
  );
}

function Logo({ config, onChange }: { config: QrConfig; onChange: (part: Partial<QrConfig>) => void }) {
  const { brand } = useAddey();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!LOGO_TYPES.includes(file.type)) return setProblem('Use a PNG, JPG or SVG picture.');
    if (file.size > LOGO_MAX_MB * 1024 * 1024) return setProblem(`Keep it under ${LOGO_MAX_MB} MB.`);
    setProblem(null);
    setBusy(true);
    try {
      const logoUrl = await uploadFile(StorageBucket.Brands, `brands/${brand.id}/qr-logos`, file, { noCompress: file.type === 'image/svg+xml' });
      onChange({ logoUrl, logoSize: QR_LOGO_DEFAULT });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium leading-4">Logo in the middle</p>
      <input
        ref={picker}
        type="file"
        accept={LOGO_TYPES.join(',')}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void upload(file);
        }}
      />
      {config.logoUrl ? (
        <div className={cn(CARD, 'flex items-center gap-3 p-2.5')}>
          <img src={config.logoUrl} alt="Your logo" className="h-10 w-10 shrink-0 rounded-[6px] border border-[#eceeee] object-contain" />
          <label className="min-w-0 flex-1 text-[12px] text-[#5b6060]">
            Size · {config.logoSize ?? QR_LOGO_DEFAULT}% of the code
            <input
              type="range"
              min={8}
              max={30}
              value={config.logoSize ?? QR_LOGO_DEFAULT}
              onChange={(e) => onChange({ logoSize: Number(e.target.value) })}
              className="block h-6 w-full accent-[#0e8fc7]"
            />
          </label>
          <IconBtn label="Remove the logo" onClick={() => onChange({ logoUrl: undefined, logoSize: undefined })}>
            <Trash2 className="h-4 w-4" />
          </IconBtn>
        </div>
      ) : (
        <Btn look="outline" disabled={busy} onClick={() => picker.current?.click()}>
          <ImagePlus className="h-4 w-4" aria-hidden /> {busy ? 'Adding…' : 'Add a logo'}
        </Btn>
      )}
      <p className={cn('mt-1.5 text-[12px]', problem ? 'text-[#b42318]' : 'text-[#6c7272]')} role={problem ? 'alert' : undefined}>
        {problem ?? `PNG, JPG or SVG, up to ${LOGO_MAX_MB} MB.`}
      </p>
    </div>
  );
}

function Risks({ config, onChange }: { config: QrConfig; onChange: (config: QrConfig) => void }) {
  const { contrast, corners, inverted, logo, blocking } = qrRisks(config);
  if (contrast === null && corners === null && !inverted && logo === null) return null;
  return (
    <div className="space-y-2">
      {(contrast !== null || inverted) && (
        <Note
          tone={blocking ? 'red' : 'amber'}
          title={blocking ? 'Phones may not scan this' : 'Some phones may struggle'}
          action={
            <button
              type="button"
              className={NOTE_LINK}
              onClick={() => onChange({ ...config, foregroundColor: '#0a0a0a', backgroundColor: undefined, cornerColor: undefined })}
            >
              Use black on white →
            </button>
          }
        >
          {contrast !== null
            ? `The colours are ${contrast.toFixed(1)}:1 against each other. Use a darker one: at least ${blocking ? QR_CONTRAST_MIN : QR_CONTRAST_GOOD}:1.`
            : 'Many phones can’t read light codes on a dark background. Swap the two colours.'}
        </Note>
      )}
      {corners !== null && (
        <Note
          tone={blocking ? 'red' : 'amber'}
          title={blocking ? 'Phones may not scan this' : 'Some phones may struggle'}
          action={
            <button type="button" className={NOTE_LINK} onClick={() => onChange({ ...config, cornerColor: undefined })}>
              Match the dots →
            </button>
          }
        >
          The corner squares are too pale, and phones find the code by them. Pick a darker colour.
        </Note>
      )}
      {logo !== null && (
        <Note
          tone="amber"
          title={`The logo covers ${logo}% of the code`}
          action={
            <button type="button" className={NOTE_LINK} onClick={() => onChange({ ...config, logoSize: QR_LOGO_DEFAULT })}>
              Shrink the logo →
            </button>
          }
        >
          Keep it under {QR_LOGO_MAX}% so every phone can read the code.
        </Note>
      )}
    </div>
  );
}

/** The preview and the choices as one card, for a code that isn't saved yet. `slug` is null until one is chosen. */
export function QrDesignCard({
  slug,
  value,
  onChange,
  className,
}: {
  slug: string | null;
  value: QrConfig;
  onChange: (config: QrConfig) => void;
  className?: string;
}) {
  return (
    <section aria-label="QR design" className={cn(CARD, 'p-5', className)}>
      <h2 className="text-[15px] font-semibold leading-5">QR design</h2>
      <QrPreview slug={slug || 'your-link'} config={value} unsaved className="mt-4" />
      <div className="mt-2.5 text-center text-[12px] leading-[17px] text-[#6c7272]">
        <p className="truncate font-medium text-[#0e7ca8]">{slug ? shortDisplay(slug) : 'Your short link goes here'}</p>
        <p>Live preview. Save it to download.</p>
      </div>
      <div className="mt-5">
        <QrDesigner value={value} onChange={onChange} />
      </div>
    </section>
  );
}

/** On a phone the design is a step of its own, behind one button. */
export function PhoneQrDesign({ slug, value, onChange }: { slug: string; value: QrConfig; onChange: (config: QrConfig) => void }) {
  const [open, setOpen] = useState(false);
  const risky = qrRisks(value).blocking;
  return (
    <div className="flex items-center gap-3 rounded-[10px] bg-[#f5f6f6] p-3 md:hidden">
      <CodeQr slug={slug} config={value} size={72} />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium">QR style</p>
        <p className={cn('break-all text-[12px]', risky ? 'text-[#b42318]' : 'text-[#6c7272]')}>
          {risky ? 'Phones may not scan this' : shortDisplay(slug)}
        </p>
      </div>
      <Btn look="outline" onClick={() => setOpen(true)}>
        Edit
      </Btn>
      {open && <QrDesignModal slug={slug} value={value} onChange={onChange} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Every choice, in a window. Changes show behind it as they're made. */
export function QrDesignModal({
  slug,
  value,
  onChange,
  onClose,
}: {
  slug: string;
  value: QrConfig;
  onChange: (config: QrConfig) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="QR design" onClose={onClose} className="max-w-[440px]">
      <div className="p-5">
        <CodeQr slug={slug} config={value} size={170} className="mx-auto" />
        <div className="mt-5">
          <QrDesigner value={value} onChange={onChange} />
        </div>
        <Btn look="app" className="mt-5 h-11 w-full" onClick={onClose}>
          Done
        </Btn>
      </div>
    </Modal>
  );
}
