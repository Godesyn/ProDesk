/** The frame around the screens where a signature is made, and a few fields only they have. */
import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { ChevronLeft, ImageUp, Sparkles, Trash2 } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { getErrorMessage } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { ColorPicker } from '@shared/components/ui/color-picker';
import { Note, PageHead } from '@shared/components/prodesk/page';
import { Btn, buttonClass } from '@shared/components/prodesk/ui';
import { useSigkitt } from '../sigkitt';
import { pictureIssue, shrinkPicture, toUpload, type PictureKind } from './pictures';
import { PhonePreview, PreviewPanel } from './preview';
import { useStudio } from './studio';

const BACK = buttonClass('outline', 'mb-3 h-9 gap-1 px-2.5 md:h-8');

/** Goes up one level. A link, so the studio can ask before unsaved work is left. */
export const BackTo = ({ href, children = 'Go back' }: { href: string; children?: ReactNode }) => (
  <Link href={href} className={BACK}>
    <ChevronLeft className="h-4 w-4" aria-hidden /> {children}
  </Link>
);

/** The same, to an earlier step of one screen. */
export const BackButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className={BACK}>
    <ChevronLeft className="h-4 w-4" aria-hidden /> Go back
  </button>
);

/** "Generate with AI", in the dark violet it has everywhere. */
export const GenerateLink = ({ href = '/generate', children = 'Generate with AI', className }: { href?: string; children?: ReactNode; className?: string }) => (
  <Link
    href={href}
    className={buttonClass('primary', cn('bg-[linear-gradient(100deg,#2b1648,#6d3bb0)] hover:bg-[linear-gradient(100deg,#2b1648,#6d3bb0)] hover:brightness-110', className))}
  >
    <Sparkles className="h-4 w-4" aria-hidden /> {children}
  </Link>
);

const STEPS = ['Template', 'Your details', 'Check', 'Install'];

/** How far along a first signature is. */
export function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  return (
    <div className="mb-5">
      <ol className="flex gap-1.5">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i + 1 === at ? 'step' : undefined} className={cn('h-1 flex-1 rounded-full', i < at ? 'bg-[var(--app)]' : 'bg-[#e6e2ee]')}>
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** What you do on the left, what comes of it on the right. */
export const COLUMNS = 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)]';

/** One part of the signature with the preview beside it, and the button that keeps it. */
export function SectionScreen({
  title,
  sub,
  blocked,
  children,
}: {
  title: string;
  sub?: ReactNode;
  /** What has to be put right first, in words. */
  blocked?: string | null;
  children: ReactNode;
}) {
  const { path, saving, commit, changed, kind, department } = useStudio();
  const save = (
    <Btn look="app" className="h-11 w-full" disabled={saving || !!blocked} onClick={() => void commit(path)}>
      {saving ? 'Saving…' : changed.length ? 'Save and confirm' : 'Done'}
    </Btn>
  );
  return (
    <>
      <BackTo href={path} />
      <PageHead title={title} sub={sub ?? (kind === 'department' ? `For everyone in ${department.name}.` : undefined)} />
      <div className={COLUMNS}>
        <div className="min-w-0 space-y-4">
          <PhonePreview className="lg:hidden" />
          {children}
          {blocked && <Note tone="red">{blocked}</Note>}
        </div>
        <PreviewPanel className="h-fit max-lg:hidden lg:sticky lg:top-4">
          <div className="mt-4">{save}</div>
        </PreviewPanel>
      </div>
      {/* On a phone the button stays under the thumb. */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-5 border-t border-[#eceeee] bg-white px-4 py-3 md:-mx-8 md:px-8 lg:hidden">{save}</div>
    </>
  );
}

/** A switch or a field with its name on the left. */
export function Line({ title, sub, children, className }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium leading-5">{title}</p>
        {sub && <p className="text-[12.5px] leading-[18px] text-[#6c7272]">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function ColourField({ label, value, onChange, className }: { label: string; value: string; onChange: (hex: string) => void; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-1.5 text-[12.5px] font-medium leading-4">{label}</p>
      <ColorPicker value={value} onChange={onChange} ariaLabel={`${label}: ${value}`} className="h-10 min-w-[124px] bg-white font-mono" />
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = ' px',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12.5px] leading-4">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <output htmlFor={id} className="tabular-nums text-[#4b4f4f]">
          {value}
          {unit}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="site-slider h-8 w-full"
        style={{ '--filled': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

/** Uploads a picture to the brand. `forMe` is for a person's own, through their install link. */
export function useUpload() {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const upload = useMutation(trpc.sigkitt.uploadPicture.mutationOptions());
  return async (file: File) => upload.mutateAsync({ brandId: brand.id, picture: await toUpload(file) });
}

interface Uploaded {
  url: string;
  key?: string;
}

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/heic,image/heif,.heic,.heif';

/**
 * Choosing a picture. Email apps drop big or unusual ones, so those are offered a
 * smaller copy before anything is uploaded.
 */
export function PictureField({
  title,
  hint,
  kind,
  url,
  upload,
  onChange,
  className,
}: {
  title: string;
  hint: string;
  kind: PictureKind;
  url: string;
  upload: (file: File) => Promise<Uploaded>;
  /** Null = take it out. */
  onChange: (picture: Uploaded | null) => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ title: string; text: string; file?: File } | null>(null);
  const [over, setOver] = useState(false);

  const send = async (file: File, shrink: boolean) => {
    setBusy(true);
    try {
      onChange(await upload(shrink ? await shrinkPicture(file, kind) : file));
      setWrong(null);
    } catch (e) {
      setWrong({ title: 'That picture didn’t go in', text: getErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };
  const take = (file: File | undefined) => {
    if (!file) return;
    const issue = pictureIssue(file);
    if (issue) setWrong({ ...issue, file });
    // Photos are always cut square: a tall one would come out squashed.
    else void send(file, kind === 'photo' && file.type !== 'image/gif');
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };

  return (
    <div className={className}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn('flex items-center gap-3 rounded-[10px] border border-[#e2e4e5] bg-white p-3', over && 'border-[var(--app)] bg-[var(--app-pale)]')}
      >
        <span
          className={cn(
            'grid shrink-0 place-items-center overflow-hidden rounded-[8px] bg-[#f3f4f4] text-[#8a8f8f]',
            kind === 'banner' ? 'h-12 w-28' : 'h-14 w-14',
          )}
        >
          {url ? <img src={url} alt="" className={cn('h-full w-full', kind === 'photo' ? 'object-cover' : 'object-contain')} /> : <ImageUp className="h-5 w-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-medium leading-5">{title}</p>
          <p className="text-[12px] leading-[17px] text-[#6c7272]">{hint}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Btn look="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : url ? 'Change' : 'Upload'}
          </Btn>
          {url && (
            <button
              type="button"
              aria-label={`Remove ${title.toLowerCase()}`}
              title="Remove"
              onClick={() => onChange(null)}
              className="grid h-9 w-9 place-items-center rounded-[6px] text-[#6c7272] outline-none hover:bg-[#eceeee] focus-visible:ring-2 focus-visible:ring-[#121414]"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {wrong && (
        <Note
          tone="red"
          className="mt-2"
          title={wrong.title}
          action={
            <span className="flex flex-wrap gap-2">
              {wrong.file && (
                <Btn look="outline" disabled={busy} onClick={() => void send(wrong.file!, true)}>
                  {busy ? 'Working…' : 'Compress & convert'}
                </Btn>
              )}
              <Btn look="outline" disabled={busy} onClick={() => input.current?.click()}>
                Choose another
              </Btn>
            </span>
          }
        >
          {wrong.text}
        </Note>
      )}
    </div>
  );
}
