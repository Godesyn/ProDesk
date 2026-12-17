import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link } from 'wouter';
import { useTRPC } from '../../lib/trpc';
import { getErrorMessage } from '../../lib/errors';
import { formatPrice } from '../../lib/utils';
import { signOut } from '../../auth/auth-context';
import { clearStarterApp, starterApp, type StarterApp } from '../../auth/desk/starter-app';
import { BrandArt, SwitchesArt } from '../../auth/desk/art';
import { Actions, DeskAuthLayout, FORM, Steps, Title, useAppPrices } from '../../auth/desk/layout';
import { Field, SolidButton } from '../../auth/desk/fields';
import { PRODESK_APPS } from '../../components/prodesk/app-tile';
import { InvitationsSection } from '../role-selection';
import { uploadBrandFile } from '../brand/storage';

const LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml';
const LOGO_MAX_MB = 5;

/**
 * Steps 2 and 3 for someone who has no brand yet: name it, then see what things
 * cost. `onDone` is called when they press the last button; the host keeps this
 * mounted until then, because the brand already exists by step 3.
 */
export function DeskSetup({
  onBrandCreated,
  onDone,
}: {
  onBrandCreated: () => void;
  onDone: () => void;
}) {
  const app = useMemo(() => starterApp(), []);
  const [brand, setBrand] = useState<string | null>(null);

  return brand === null ? (
    <NameBrand
      app={app}
      onCreated={(name) => {
        onBrandCreated();
        setBrand(name);
      }}
    />
  ) : (
    <WhatItCosts
      app={app}
      brand={brand}
      onDone={() => {
        clearStarterApp();
        onDone();
      }}
    />
  );
}

/** "harbourcafe.com" → "https://harbourcafe.com"; null when it isn't a site. */
function toUrl(raw: string): string | null {
  const text = raw.trim();
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    return /^[^.\s]+(\.[^.\s]+)+$/.test(url.hostname) ? full : null;
  } catch {
    return null;
  }
}

function NameBrand({ app, onCreated }: { app: StarterApp | null; onCreated: (name: string) => void }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [logo, setLogo] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ name?: string; website?: string }>({});
  const [busy, setBusy] = useState(false);
  const preview = useObjectUrl(logo);

  const createBrand = useMutation(trpc.brands.create.mutationOptions());
  const saveLogo = useMutation(trpc.brands.updateLogo.mutationOptions());
  const switchContext = useMutation(trpc.auth.switchContext.mutationOptions());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const url = website.trim() ? toUrl(website) : '';
    if (url === null) {
      setErrors({ website: 'That doesn’t look like a website. Try harbourcafe.com.' });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const created = await createBrand.mutateAsync({
        businessName: name.trim(),
        website: url,
        finishesSignup: true,
      });
      if (logo) {
        // The brand exists now, so a failed picture must not stop them here.
        await uploadBrandFile(created.id, 'logos', logo)
          .then((logoUrl) => saveLogo.mutateAsync({ brandId: created.id, logoUrls: [logoUrl] }))
          .catch(() => toast.error('Your logo didn’t upload. You can add it later in Brand kit.'));
      }
      // Creating a first brand already selects it; this covers someone who arrived
      // with another role (an agency owner, say). The app retries it if it fails.
      await switchContext.mutateAsync({ type: 'brand', entityId: created.id }).catch(() => null);
      onCreated(created.businessName);
      await qc.invalidateQueries();
    } catch (err) {
      setErrors({ name: getErrorMessage(err, 'We couldn’t save that. Please try again.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <DeskAuthLayout
      app={app}
      headline={['Tell us about your brand.']}
      intro={
        app
          ? `Your brand is the workspace in ProDesk. Every app — starting with ${PRODESK_APPS[app].name} — works inside it.`
          : 'Your brand is the workspace in ProDesk. Every app works inside it.'
      }
      art={<BrandArt name={name} logo={preview} />}
      corner={
        <span className="flex gap-5">
          <Link href="/profile" className="grid min-h-9 place-items-center hover:text-[#0a0a0a]">
            Account
          </Link>
          <button type="button" onClick={() => void signOut()} className="min-h-9 hover:text-[#0a0a0a]">
            Log out
          </button>
        </span>
      }
    >
      <form onSubmit={submit} className={FORM}>
        <Steps at={2} />
        <Title>Name your brand</Title>
        <div className="flex flex-col gap-4">
          <Field
            label="Brand name"
            required
            autoFocus
            autoComplete="organization"
            maxLength={120}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            error={errors.name}
            placeholder="Harbour Café"
            disabled={busy}
          />
          <Field
            label="Website (optional)"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value);
              setErrors((x) => ({ ...x, website: undefined }));
            }}
            error={errors.website}
            hint={app === 'sigkitt' ? 'We’ll add it to your signatures.' : 'We’ll use it as the first destination suggestion.'}
            placeholder="harbourcafe.com"
            disabled={busy}
          />
          <LogoField
            usedIn={app === 'sigkitt' ? 'your signatures' : 'QR codes'}
            file={logo}
            preview={preview}
            onPick={setLogo}
            disabled={busy}
          />
        </div>
        <Actions>
          <SolidButton disabled={busy || !name.trim()}>{busy ? 'Setting up your brand…' : 'Continue'}</SolidButton>
        </Actions>
      </form>
      {/* Invited to someone else's brand? They can join it instead. */}
      <InvitationsSection />
    </DeskAuthLayout>
  );
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function LogoField({
  usedIn,
  file,
  preview,
  onPick,
  disabled,
}: {
  usedIn: string;
  file: File | null;
  preview: string | null;
  onPick: (file: File | null) => void;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function take(picked: File | undefined) {
    if (!picked) return;
    if (!LOGO_TYPES.split(',').includes(picked.type)) return setError('Use a PNG, JPG, WebP or SVG picture.');
    if (picked.size > LOGO_MAX_MB * 1024 * 1024) return setError(`Use a picture under ${LOGO_MAX_MB} MB.`);
    setError(null);
    onPick(picked);
  }

  return (
    <div>
      <p className="mb-1.5 text-[13px] leading-5 text-[#4b4f4f]">Logo (optional — used in {usedIn} later)</p>
      <input
        ref={input}
        type="file"
        accept={LOGO_TYPES}
        className="hidden"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = ''; // so the same file can be picked again
        }}
      />
      {file && preview ? (
        <div className="flex h-[84px] items-center gap-3.5 rounded-[6px] border border-[#e1e4e4] px-4">
          <img src={preview} alt="Your logo" className="h-14 w-14 rounded-[5px] bg-[#f4f5f5] object-contain" />
          <span className="min-w-0 flex-1 truncate text-[13px]">{file.name}</span>
          <button
            type="button"
            onClick={() => onPick(null)}
            disabled={disabled}
            className="min-h-9 px-1 text-[13px] font-medium underline underline-offset-2"
          >
            Remove
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files[0]);
          }}
          className={`h-[84px] w-full rounded-[6px] border border-dashed text-[14px] text-[#6c7272] transition-colors hover:border-[#0a0a0a] hover:text-[#0a0a0a] ${
            over ? 'border-[#0a0a0a] bg-[#f4f5f5]' : 'border-[#b9bebe]'
          }`}
        >
          Add logo (optional)
        </button>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-[13px] leading-[18px] text-[#d92d20]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Step 3. The design also takes a card here; until payments are switched on the
 * step shows the prices and lets everyone through, which is the design's "Skip".
 */
function WhatItCosts({
  app,
  brand,
  onDone,
}: {
  app: StarterApp | null;
  brand: string;
  onDone: () => void;
}) {
  const prices = useAppPrices();
  const perMonth = (p: { amount: number; currency: string } | null | undefined, tight = false): ReactNode =>
    p ? `${formatPrice(p.amount, p.currency)}${tight ? '/mo' : ' / mo'}` : '—';

  const addey = [
    { label: 'Each live code', price: prices?.addeyLiveCode },
    { label: 'Each live campaign', price: prices?.addeyLiveCampaign },
  ];
  const sigkitt = [{ label: 'Each person with a signature', price: prices?.sigkittPerson }];
  const rows = app === 'addey' ? addey : app === 'sigkitt' ? sigkitt : [...addey, ...sigkitt];

  return (
    <DeskAuthLayout
      app={app}
      headline={['Build free.', 'Pay only when it’s live.']}
      intro={
        app === 'sigkitt'
          ? 'No plans, no tiers. Design as many signatures as you like — pay for the people who use one.'
          : 'No plans, no tiers. Make as many links as you like — switch a code on when it’s ready to print.'
      }
      art={
        <SwitchesArt
          rows={
            app === 'sigkitt'
              ? [
                  { label: 'Mia Kendall', on: true, price: perMonth(prices?.sigkittPerson, true) },
                  { label: 'Sam Rivera', on: true, price: perMonth(prices?.sigkittPerson, true) },
                  { label: 'Winter banner (draft)', on: false, price: 'Free' },
                ]
              : [
                  { label: 'Website destination', on: true, price: perMonth(prices?.addeyLiveCode, true) },
                  { label: 'Table links', on: true, price: perMonth(prices?.addeyLiveCode, true) },
                  { label: 'Spring flyer (draft)', on: false, price: 'Free' },
                ]
          }
        />
      }
    >
      <div className={FORM}>
        <Steps at={3} />
        <Title sub="Nothing to pay today.">
          <span className="break-words">
            {app ? `Add ${PRODESK_APPS[app].name} to ${brand}` : `${brand} is ready`}
          </span>
        </Title>
        <dl className="rounded-[12px] border border-[#e1e4e4] px-4 text-[14px]">
          {[{ label: 'Building & drafts', value: 'Free' as ReactNode }, ...rows.map((r) => ({ label: r.label, value: perMonth(r.price) }))].map(
            (r) => (
              <div
                key={r.label}
                className="flex h-[50px] items-center justify-between border-b border-[#f0f1f1] last:border-0"
              >
                <dt>{r.label}</dt>
                <dd className="font-medium">{r.value}</dd>
              </div>
            ),
          )}
        </dl>
        <Actions>
          <SolidButton type="button" autoFocus onClick={onDone}>
            Open ProDesk
          </SolidButton>
          <p className="text-[13px] leading-5 text-[#6c7272]">
            You’ll add a card later, when you switch something on.
          </p>
        </Actions>
      </div>
    </DeskAuthLayout>
  );
}
