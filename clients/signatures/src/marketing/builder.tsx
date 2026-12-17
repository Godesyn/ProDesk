/**
 * "Build your signature right here": the real signature maker on the public page.
 * What it copies is what a signed-up person would paste, without the example photo
 * and banner (those need an account to live somewhere).
 */
import { useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { TemplateId } from '@server/modules/signatures/content';
import { generateSignatureHtmlForExport, makeSignatureUrlsAbsolute, type SignatureData } from '@shared/signatures';
import { Pick } from '@shared/components/prodesk/page';
import { Switch } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { copyFor } from '../app/parts/copy';
import { Drawn, type ReaderApp } from '../app/parts/drawn';
import { MailWindow, Shrink, SpringBanner, harbour, initialsPhoto } from './pictures';

const TEMPLATES: { id: TemplateId; name: string }[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'modern', name: 'Modern' },
  { id: 'minimal', name: 'Minimal' },
  { id: 'brandedcard', name: 'Card' },
];

const COLOURS = [
  { hex: '#8855cf', name: 'Violet' },
  { hex: '#0f4c5c', name: 'Teal' },
  { hex: '#121414', name: 'Black' },
  { hex: '#c2410c', name: 'Orange' },
  { hex: '#2563eb', name: 'Blue' },
];

const APPS: { id: ReaderApp; name: string; window: string }[] = [
  { id: 'gmail', name: 'Gmail', window: 'Gmail · New message' },
  { id: 'outlook', name: 'Outlook', window: 'Outlook · New message' },
  { id: 'apple', name: 'Apple Mail', window: 'Mail · New message' },
];

const LOOKS = [
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' },
] as const;

const FIELD = 'h-10 w-full rounded-[8px] border border-[#e6e3ee] bg-[#fbfafc] px-3 text-[14px] outline-none transition-colors focus:border-[#8855cf] focus:bg-white';
const SMALL = 'text-[11px] font-medium uppercase tracking-[0.1em] text-[#6c7272]';
const COPY_BUTTON = 'h-10 whitespace-nowrap rounded-[8px] px-3.5 text-[13.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7443c4]';

/** "harbourcafe.com.au" from whatever was typed. */
const domainOf = (website: string) => website.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0]!.toLowerCase();

function Field({ label, value, onChange, max = 60 }: { label: string; value: string; onChange: (value: string) => void; max?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium text-[#4b4f4f]">
        {label}
      </label>
      <input id={id} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} className={FIELD} />
    </div>
  );
}

export function Builder() {
  const [name, setName] = useState('Michael Kent');
  const [title, setTitle] = useState('Marketing Lead');
  const [company, setCompany] = useState('Harbour Café');
  const [phone, setPhone] = useState('+61 2 9000 1234');
  const [website, setWebsite] = useState('harbourcafe.com.au');
  const [template, setTemplate] = useState<TemplateId>('classic');
  const [colour, setColour] = useState(COLOURS[0]!.hex);
  const [photo, setPhoto] = useState(true);
  const [banner, setBanner] = useState(false);
  const [app, setApp] = useState<ReaderApp>('gmail');
  const [look, setLook] = useState<'light' | 'dark'>('light');

  const data = useMemo<SignatureData>(() => {
    const domain = domainOf(website);
    const first = name.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9.-]/g, '');
    return {
      ...harbour(template, colour),
      fullName: name.trim(),
      jobTitle: title.trim(),
      company: company.trim(),
      phone: phone.trim(),
      website: domain ? `https://${domain}` : '',
      email: first && domain ? `${first}@${domain}` : '',
      address: '',
      photoUrl: initialsPhoto(name || '?', colour),
      showPhoto: photo,
      theme: look,
      googleReviews: 'https://g.page/r/harbourcafe/review',
    };
  }, [name, title, company, phone, website, template, colour, photo, look]);

  async function copy(as: 'rich' | 'html') {
    // The example photo and banner only exist on this page.
    const html = makeSignatureUrlsAbsolute(generateSignatureHtmlForExport({ ...data, theme: 'auto', photoUrl: '', showPhoto: false, showBanner: false }, {}));
    try {
      await copyFor(as === 'html' ? 'other' : app, html);
      toast.success(as === 'html' ? 'HTML copied' : `Copied for ${APPS.find((a) => a.id === app)!.name}`, {
        description: 'Paste it into the signature box. Your photo, banners & click counts come with a free account.',
      });
    } catch {
      toast.error('Your browser didn’t let us copy.', { description: 'Start free and SigKitt shows you other ways to install it.' });
    }
  }

  const reader = APPS.find((a) => a.id === app)!;
  const dark = look === 'dark';

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,350px)_minmax(0,1fr)] lg:gap-5">
      <div className="rounded-[18px] border border-[#e6e3ee] bg-white p-4 md:p-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name" value={name} onChange={setName} max={40} />
          <Field label="Job title" value={title} onChange={setTitle} max={40} />
          <div className="col-span-2">
            <Field label="Company" value={company} onChange={setCompany} />
          </div>
          <Field label="Phone" value={phone} onChange={setPhone} max={30} />
          <Field label="Website" value={website} onChange={setWebsite} />
        </div>
        <p className={cn(SMALL, 'mb-2 mt-5')}>Template</p>
        <Pick label="Template" value={template} options={TEMPLATES} onChange={setTemplate} className="w-full [&>button]:flex-1" />
        <p className={cn(SMALL, 'mb-2 mt-5')}>Brand colour</p>
        <div role="group" aria-label="Brand colour" className="flex gap-2">
          {COLOURS.map((c) => (
            <button
              key={c.hex}
              type="button"
              aria-label={c.name}
              aria-pressed={c.hex === colour}
              onClick={() => setColour(c.hex)}
              className={cn(
                'grid h-9 w-9 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#7443c4]',
                c.hex === colour && 'ring-2 ring-[#121414] ring-offset-2',
              )}
            >
              <span className="h-7 w-7 rounded-full" style={{ background: c.hex }} />
            </button>
          ))}
        </div>
        <div className="mt-4 space-y-1">
          <label className="flex items-center gap-2 text-[14px]">
            <Switch on={photo} onChange={setPhoto} label="Photo" className="-ml-1.5" /> Photo
          </label>
          <label className="flex items-center gap-2 text-[14px]">
            <Switch on={banner} onChange={setBanner} label="Campaign banner" className="-ml-1.5" /> Campaign banner
          </label>
        </div>
      </div>

      <div className="min-w-0 rounded-[20px] border border-[#ebe6f5] bg-[#f6f3fc] p-2.5 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Pick label="Email app" value={app} options={APPS} onChange={setApp} className="bg-white/70" />
          <Pick label="Light or dark" value={look} options={LOOKS} onChange={setLook} className="bg-white/70" />
          <span className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            <button type="button" onClick={() => copy('rich')} className={cn(COPY_BUTTON, 'flex-1 bg-[#22124a] text-white hover:bg-[#2e1a5f]')}>
              Copy signature
            </button>
            <button type="button" onClick={() => copy('html')} className={cn(COPY_BUTTON, 'flex-1 bg-white text-[#121414] hover:bg-[#f1eef8]')}>
              Copy HTML
            </button>
          </span>
        </div>
        <MailWindow title={reader.window} subject="Quick hello" dark={dark} className="mt-4">
          <p>Hi Jordan,</p>
          <p className="mt-3">Lovely to meet you today. My details are below.</p>
          <p className="mt-3">Cheers,</p>
          <Shrink className="mt-4">
            <Drawn data={data} as={app} />
          </Shrink>
          {banner && <SpringBanner className="mt-4" />}
        </MailWindow>
      </div>
    </div>
  );
}
