/** A campaign's banners: adding them, their order and where each one goes. */
import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Sparkles, Trash2 } from '@shared/components/icons';
import { toast } from 'sonner';
import { plural } from '@shared/lib/desk-format';
import { getErrorMessage } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { Text } from '@shared/components/prodesk/page';
import { Btn, IconBtn } from '@shared/components/prodesk/ui';
import { useSigkitt } from '../sigkitt';
import { BannerMaker } from './banner-maker';
import type { BannerDraft } from './campaign';
import { pictureIssue, shrinkPicture } from './pictures';
import { useUpload } from './pieces';

const MAX_BANNERS = 10;

export function CampaignBanners({
  banners,
  wrongLinks,
  error,
  name,
  shown,
  onShow,
  onChange,
}: {
  banners: BannerDraft[];
  wrongLinks: string[];
  error?: string;
  /** Of the campaign: what a banner made here starts with. */
  name: string;
  /** The key of the one in the preview. */
  shown?: string;
  onShow: (key: string) => void;
  /** Given a change, not a list: uploads finish while other things are typed. */
  onChange: (change: (now: BannerDraft[]) => BannerDraft[]) => void;
}) {
  const { departments } = useSigkitt();
  const upload = useUpload();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [making, setMaking] = useState(false);
  const room = MAX_BANNERS - banners.length;

  const add = async (file: File) => {
    // What email apps would choke on is made smaller by itself.
    const { url, key = '' } = await upload(pictureIssue(file) ? await shrinkPicture(file, 'banner') : file);
    onChange((now) => [...now, { key: crypto.randomUUID(), imageUrl: url, imageKey: key, link: '' }]);
  };
  const addAll = async (files: File[]) => {
    const some = files.slice(0, room);
    if (files.length > room) toast(`A campaign can have ${MAX_BANNERS} banners, so we took the first ${room}.`);
    setBusy(some.length);
    for (const file of some) {
      await add(file).catch((e) => toast.error(`${file.name}: ${getErrorMessage(e)}`));
      setBusy((n) => n - 1);
    }
  };
  const move = (at: number, by: 1 | -1) =>
    onChange((now) => {
      const next = [...now];
      [next[at], next[at + by]] = [next[at + by]!, next[at]!];
      return next;
    });
  const { primaryColor, secondaryColor, barColor } = departments[0]!.design;
  const colours = [...new Set([primaryColor, secondaryColor, barColor].flatMap((c) => (c ? [c.toLowerCase()] : [])))];

  return (
    <section>
      <h2 className="mb-1.5 text-[12.5px] font-medium">Banners{banners.length > 0 && ` · ${banners.length}`}</h2>
      <ul className="space-y-2.5">
        {banners.map((b, i) => (
          <li key={b.key} className={cn('rounded-[10px] border p-2.5', b.key === shown && banners.length > 1 ? 'border-[var(--app)]' : 'border-[#e2e4e5]')}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={`Show banner ${i + 1} in the preview`}
                onClick={() => onShow(b.key)}
                className="h-12 w-[130px] shrink-0 overflow-hidden rounded-[6px] bg-[#f3f4f4] outline-none focus-visible:ring-2 focus-visible:ring-[#121414] sm:w-[200px]"
              >
                <img src={b.imageUrl} alt="" className="h-full w-full object-contain" />
              </button>
              <p className="min-w-0 flex-1 px-1 text-[12px] text-[#6c7272]">{b.clicks !== undefined && plural(b.clicks, 'click')}</p>
              {banners.length > 1 && (
                <>
                  <IconBtn label={`Move banner ${i + 1} up`} disabled={i === 0} className="disabled:opacity-30" onClick={() => move(i, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn label={`Move banner ${i + 1} down`} disabled={i === banners.length - 1} className="disabled:opacity-30" onClick={() => move(i, 1)}>
                    <ArrowDown className="h-4 w-4" />
                  </IconBtn>
                </>
              )}
              <IconBtn label={`Remove banner ${i + 1}`} onClick={() => onChange((now) => now.filter((x) => x.key !== b.key))}>
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </div>
            <Text
              className="mt-2.5"
              label="Its own link (optional)"
              inputMode="url"
              value={b.link}
              placeholder="Same as the campaign"
              error={wrongLinks.includes(b.key) ? 'That isn’t a full web address.' : undefined}
              onChange={(e) => onChange((now) => now.map((x) => (x.key === b.key ? { ...x, link: e.target.value } : x)))}
            />
          </li>
        ))}
      </ul>
      {room > 0 && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void addAll([...e.dataTransfer.files]);
          }}
          className={cn(
            'flex flex-col items-center gap-3 rounded-[10px] border border-dashed p-5 text-center',
            error ? 'border-[#d92d20]' : 'border-[#cdbbe8]',
            banners.length > 0 && 'mt-2.5',
          )}
        >
          <div className="flex flex-wrap justify-center gap-2">
            <Btn look="outline" disabled={busy > 0} onClick={() => input.current?.click()}>
              <ImagePlus className="h-4 w-4" aria-hidden /> {busy ? 'Uploading…' : 'Upload a banner'}
            </Btn>
            <Btn look="outline" disabled={busy > 0} onClick={() => setMaking(true)}>
              <Sparkles className="h-4 w-4" aria-hidden /> Make one here
            </Btn>
          </div>
          <p className="text-[12px] text-[#6c7272]">PNG or JPG, about 600 × 120.{banners.length > 0 && ' With more than one, they take turns.'}</p>
        </div>
      )}
      {error && <p className="mt-1.5 text-[12px] text-[#b42318]">{error}</p>}
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          void addAll([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      {making && <BannerMaker name={name} colours={colours} onMade={add} onClose={() => setMaking(false)} />}
    </section>
  );
}
