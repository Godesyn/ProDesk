/**
 * Choosing an email app, copying the signature for it and the steps to paste it.
 * Used by people signed in to SigKitt and by everyone else through their own link.
 */
import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink } from '@shared/components/icons';
import { toast } from 'sonner';
import { EMAIL_APP_NAMES, type EmailApp } from '@server/modules/signatures/install-status';
import type { SignatureData } from '@shared/signatures';
import { saveFile } from '@shared/lib/files';
import { getErrorMessage, toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { LINK, Note, Pick } from '@shared/components/prodesk/page';
import { Btn, CARD, buttonClass } from '@shared/components/prodesk/ui';
import { copyFor, emailHtml, type Owner } from './copy';
import { EMAIL_APP_GUIDES, guideFor } from './email-apps';

export function Installer({
  data,
  ready,
  onInstalled,
  emailSteps,
  aside,
  note,
  blocked,
}: {
  /** Without any campaign in it: the banner's address is added while copying. */
  data: SignatureData;
  /** Whose it is, so clicks and banners are theirs. Asked for on the first copy. */
  ready: () => Promise<Owner>;
  onInstalled: (app: EmailApp) => Promise<unknown>;
  emailSteps?: () => Promise<unknown>;
  /** Beside the list: the preview. */
  aside: ReactNode;
  note?: ReactNode;
  blocked?: boolean;
}) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [app, setApp] = useState<EmailApp | null>(null);
  const [busy, setBusy] = useState<EmailApp | 'file' | 'email' | 'done' | null>(null);
  const [copied, setCopied] = useState(false);

  const html = async () => {
    const owner = await ready();
    return emailHtml(data, owner, (requests) =>
      qc.fetchQuery({ ...trpc.signatures.icons.batchColorize.queryOptions({ brandId: owner.brandId, requests }), staleTime: Infinity }),
    );
  };
  const copy = async (to: EmailApp) => {
    setBusy(to);
    setCopied(false);
    try {
      const text = await html();
      setApp(to);
      try {
        await copyFor(to, text);
        setCopied(true);
        toast.success(`Copied for ${EMAIL_APP_NAMES[to]} — paste it into the signature box`);
      } catch {
        // The first copy waits for the server, and some browsers only allow copying straight after a click.
        toast.error('Your browser didn’t let us copy. Press the button once more.');
      }
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };
  const run = async (what: 'file' | 'email' | 'done', work: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await work();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const download = () =>
    run('file', async () => {
      const page = `<!doctype html><html><head><meta charset="utf-8"><title>Email signature</title></head><body>${await html()}</body></html>`;
      saveFile(new File([page], `${data.fullName || 'signature'} signature.html`, { type: 'text/html' }));
    });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
      <div className="min-w-0 space-y-4">
        {note}
        {app ? (
          <Guide
            app={app}
            copied={copied}
            busy={busy}
            onCopy={() => void copy(app)}
            onBack={() => setApp(null)}
            onDone={() => void run('done', () => onInstalled(app))}
          />
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {EMAIL_APP_GUIDES.map(({ id, name, where, copy: label, logo: Logo }) => (
                <li key={id} className={cn(CARD, 'flex flex-col p-4')}>
                  <div className="flex items-center gap-3">
                    <Logo />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold leading-5">{name}</p>
                      <p className="text-[12px] leading-4 text-[#6c7272]">{where}</p>
                    </div>
                  </div>
                  <Btn look={id === 'other' ? 'outline' : 'app'} className="mt-4 w-full max-md:h-11" disabled={!!busy || blocked} onClick={() => void copy(id)}>
                    {busy === id ? 'Getting it ready…' : label}
                  </Btn>
                </li>
              ))}
            </ul>
            <Note tone="blue" title="Copying isn’t installing">
              SigKitt can’t see inside your email app, so follow the steps after you copy.
            </Note>
          </>
        )}
        <p className="flex flex-wrap gap-x-5 text-[12.5px]">
          <button type="button" className={cn(LINK, 'min-h-9 disabled:opacity-50')} disabled={!!busy || blocked} onClick={() => void download()}>
            {busy === 'file' ? 'Saving…' : 'Save it as a file'}
          </button>
          {emailSteps && (
            <button
              type="button"
              className={cn(LINK, 'min-h-9 disabled:opacity-50')}
              disabled={!!busy || blocked}
              onClick={() =>
                void run('email', async () => {
                  await ready();
                  await emailSteps();
                  toast.success('Sent. Open that email on the phone or computer you write from.');
                })
              }
            >
              {busy === 'email' ? 'Sending…' : 'Email me the steps'}
            </button>
          )}
        </p>
      </div>
      <div className="min-w-0">{aside}</div>
    </div>
  );
}

function Guide({ app, copied, busy, onCopy, onBack, onDone }: {
  app: EmailApp;
  copied: boolean;
  busy: string | null;
  onCopy: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const { name, steps, open, copy, logo: Logo } = guideFor(app);
  const [on, setOn] = useState(steps[0]!.on);
  return (
    <section className={cn(CARD, 'p-4 md:p-5')}>
      <div className="flex flex-wrap items-center gap-3">
        <Logo />
        <h2 className="flex-1 text-[16px] font-semibold">Add it to {name === 'Anything else' ? 'your email app' : name}</h2>
        <button type="button" className={cn(LINK, 'min-h-9 text-[12.5px]')} onClick={onBack}>
          Choose another app
        </button>
      </div>
      {copied && (
        <p role="status" className="mt-3 flex items-center gap-2 rounded-[8px] bg-[#e8f6ee] px-3 py-2 text-[12.5px] font-medium text-[#0f5c36]">
          <Check className="h-4 w-4" aria-hidden /> Copied. Now paste it into the signature box.
        </p>
      )}
      {steps.length > 1 && <Pick label="Where you write" className="mt-4" value={on} onChange={setOn} options={steps.map((s) => ({ id: s.on, name: s.on }))} />}
      <ol className="mt-4 space-y-3">
        {steps
          .find((s) => s.on === on)!
          .list.map((step, i) => (
            <li key={step} className="flex gap-3 text-[13.5px] leading-5">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--app-pale)] text-[11px] font-semibold text-[var(--app-text)]">{i + 1}</span>
              {step}
            </li>
          ))}
      </ol>
      <div className="mt-5 flex flex-wrap gap-2 border-t border-[#eceeee] pt-4">
        <Btn look="app" className="max-md:h-11 max-md:w-full" disabled={!!busy} onClick={onDone}>
          {busy === 'done' ? 'Saving…' : 'I’ve added it'}
        </Btn>
        {open && (
          <a href={open.href} target="_blank" rel="noreferrer" className={buttonClass('outline', 'max-md:h-11 max-md:flex-1')}>
            {open.label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
        <Btn look="outline" className="max-md:h-11 max-md:flex-1" disabled={!!busy} onClick={onCopy}>
          {busy === app ? 'Copying…' : copied ? 'Copy again' : copy}
        </Btn>
      </div>
    </section>
  );
}
