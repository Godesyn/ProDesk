import { useState, type ReactNode } from 'react';
import { Check, Redo2, Undo2 } from '@shared/components/icons';
import { generateSignatureHtml, type SignatureData } from '@shared/signatures';
import { Pick } from '@shared/components/prodesk/page';
import { Btn, IconBtn, Modal } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { Drawn, Thumb, isEverywhere, type ReaderApp } from './drawn';
import { useStudio } from './studio';

/** In a reader's dark mode, a signature that doesn't insist on light goes dark with it. */
const inDark = (data: SignatureData): SignatureData => (data.theme === 'auto' && !data.backgroundColor ? { ...data, theme: 'dark' } : data);

/** An ordinary email with the signature under it. */
export function EmailFrame({
  data,
  dark,
  phone,
  as,
  className,
  children,
}: {
  data: SignatureData;
  dark?: boolean;
  phone?: boolean;
  as?: ReaderApp;
  className?: string;
  /** Instead of the usual message. */
  children?: ReactNode;
}) {
  const who = data.fullName || 'Your name';
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[10px] border text-[12.5px] leading-[19px]',
        dark ? 'border-[#3a3a3e] bg-[#18181b] text-[#e4e4e7]' : 'border-[#e2e4e5] bg-white text-[#2b2f2f]',
        phone && 'mx-auto w-full max-w-[330px] rounded-[22px]',
        className,
      )}
    >
      <dl className={cn('border-b px-4 py-2.5 text-[12px] leading-[18px]', dark ? 'border-[#2c2c30]' : 'border-[#eceeee]')}>
        {[
          ['From', `${who}${data.email ? ` <${data.email}>` : ''}`],
          ['Subject', 'Re: Can we meet on Friday?'],
        ].map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className={cn('w-12 shrink-0', dark ? 'text-[#a1a1aa]' : 'text-[#6c7272]')}>{label}</dt>
            <dd className="min-w-0 truncate">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="px-4 py-4">
        {children ?? (
          <p>
            Hi Jordan,
            <br />
            Friday at 3 works for us. See you then.
          </p>
        )}
        <div className="mt-5 overflow-x-auto">
          <Drawn data={dark ? inDark(data) : data} as={as} />
        </div>
      </div>
    </div>
  );
}

type View = 'desktop' | 'mobile' | 'dark';

/** Beside every screen of the studio: what it looks like with what's on screen now. */
export function PreviewPanel({ children, className }: { children?: ReactNode; className?: string }) {
  const { data, undo, redo, changed, saving } = useStudio();
  const [tab, setTab] = useState<'preview' | 'html'>('preview');
  const [view, setView] = useState<View>('desktop');
  return (
    <aside aria-label="Preview" className={cn('rounded-[14px] bg-[var(--app-pale)] p-4', className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center">
          <IconBtn label="Undo" disabled={!undo} onClick={() => undo?.()} className="disabled:opacity-35">
            <Undo2 className="h-4 w-4" />
          </IconBtn>
          <IconBtn label="Redo" disabled={!redo} onClick={() => redo?.()} className="disabled:opacity-35">
            <Redo2 className="h-4 w-4" />
          </IconBtn>
          <span role="status" className="ml-1.5 flex items-center gap-1 text-[12px] text-[#5b6060]">
            {saving ? 'Saving…' : changed.length ? 'Not saved yet' : <><Check className="h-3.5 w-3.5 text-[#117a46]" aria-hidden /> Saved</>}
          </span>
        </div>
        <Pick
          label="Show as"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'preview', name: 'Preview' },
            { id: 'html', name: 'HTML' },
          ]}
        />
      </div>
      {tab === 'html' ? (
        <>
          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-all rounded-[10px] bg-[#201a2c] p-3.5 font-mono text-[11px] leading-[17px] text-[#e7dff5]">
            {generateSignatureHtml(data).replace(/(data:image\/svg\+xml;base64,)[\w+/=]+/g, '$1…')}
          </pre>
          <p className="mt-2 text-[12px] leading-[17px] text-[#5b6060]">To use it, copy it from “Install”. That copy has your own links, so clicks are counted.</p>
        </>
      ) : (
        <>
          <Pick
            label="Read on"
            value={view}
            onChange={setView}
            className="mb-3 bg-white/70"
            options={[
              { id: 'desktop', name: 'Desktop' },
              { id: 'mobile', name: 'Mobile' },
              { id: 'dark', name: 'Dark mode' },
            ]}
          />
          <EmailFrame data={data} dark={view === 'dark'} phone={view === 'mobile'} />
        </>
      )}
      {children}
    </aside>
  );
}

/** Phone: the signature small at the top of a section, opened by tapping it. */
export function PhonePreview({ className }: { className?: string }) {
  const { data } = useStudio();
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full rounded-[12px] bg-[var(--app-pale)] p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
      >
        <Thumb data={data} width={440} className="h-[120px] w-full rounded-[8px] bg-white" />
        <span className="mt-2 block text-center text-[12.5px] font-medium text-[var(--app-text)]">See it in an email</span>
      </button>
      {open && <FullPreview data={data} onClose={() => setOpen(false)} />}
    </div>
  );
}

const APPS = [
  { id: 'gmail', name: 'Gmail' },
  { id: 'outlook', name: 'Outlook (Windows)' },
  { id: 'apple', name: 'Apple Mail' },
] as const;

export function FullPreview({ data, onClose, onNext }: { data: SignatureData; onClose: () => void; onNext?: () => void }) {
  const [app, setApp] = useState<ReaderApp>('gmail');
  const [dark, setDark] = useState<'light' | 'dark'>('light');
  const [screen, setScreen] = useState<'desktop' | 'mobile'>('desktop');
  const notes = [
    app === 'outlook' && 'Outlook for Windows shows square corners.',
    !isEverywhere(data.fontFamily) && 'Email apps can’t load your font, so people who don’t have it see a similar one.',
  ].filter(Boolean);
  return (
    <Modal title="Full preview" onClose={onClose} className="max-w-[760px]">
      <div className="p-4 md:p-5">
        <div className="mb-4 flex flex-wrap gap-2">
          <Pick label="Email app" value={app} onChange={setApp} options={APPS} />
          <Pick
            label="Light or dark"
            value={dark}
            onChange={setDark}
            options={[
              { id: 'light', name: 'Light' },
              { id: 'dark', name: 'Dark' },
            ]}
          />
          <Pick
            label="Screen"
            value={screen}
            onChange={setScreen}
            options={[
              { id: 'desktop', name: 'Desktop' },
              { id: 'mobile', name: 'Mobile' },
            ]}
          />
        </div>
        <EmailFrame data={data} as={app} dark={dark === 'dark'} phone={screen === 'mobile'} />
        {notes.length > 0 && <p className="mt-3 text-[12px] leading-[17px] text-[#6c7272]">{notes.join(' ')}</p>}
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            {onNext ? 'Back to editor' : 'Close'}
          </Btn>
          {onNext && (
            <Btn look="app" className="max-md:h-11" onClick={onNext}>
              Run checks
            </Btn>
          )}
        </div>
      </div>
    </Modal>
  );
}
