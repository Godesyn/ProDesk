/** The bill inside an app: the card, starting and stopping, and the invoices. Only the owner and admins see it. */
import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CreditCard, Download, ExternalLink, ReceiptText } from '../icons';
import { toast } from 'sonner';
import type { DeskApp } from '@server/modules/desk/apps';
import type { FeatureKey } from '@server/modules/feature-subscriptions/feature-keys';
import type { RouterOutputs } from '@server/trpc/router';
import { dayMonth } from '../../lib/desk-format';
import { IS_EMBEDDED } from '../../lib/embed';
import { STRIPE_PUBLISHABLE_KEY } from '../../lib/env';
import { toastError } from '../../lib/errors';
import { PRODESK_ORIGINS, originUrl } from '../../lib/origins';
import { useTRPC } from '../../lib/trpc';
import { cn, formatPrice } from '../../lib/utils';
import { StripeCardSetup } from '../billing/stripe-card-setup';
import { useConfirm } from '../ui/confirm-dialog';
import { PRODESK_APPS } from './app-tile';
import { Note } from './page';
import { Empty, Grey } from './states';
import { Btn, CARD, Chip, EYEBROW, Modal, buttonClass } from './ui';

/* ── Going to pay and coming back ───────────────────────────────────────── */

/** Where the payment page sends people when they're done: this screen, inside ProDesk if that's where they were. */
export function paidReturnUrl(app: DeskApp, path: string, result: 'success' | 'cancel'): string {
  const to = `${path}?sub=${result}`;
  return IS_EMBEDDED ? originUrl(PRODESK_ORIGINS.dashboard, `/${app}${to}`) : window.location.origin + to;
}

/** The payment page won't open inside ProDesk's window, so the whole tab goes there. */
export const goToPayment = (url: string) => {
  (window.top ?? window).location.href = url;
};

/**
 * Back from paying. The payment company tells our server separately, and that can
 * take a few seconds longer than the person does, so `look` asks until it has.
 */
export function CheckoutReturn({
  look,
  onPaid,
  words,
}: {
  look: () => Promise<boolean>;
  onPaid: () => void;
  /** What to say; `at` is the screen they paid from. */
  words: (at: string) => { paid: string; cancelled: string; slow: string };
}) {
  const [{ result, at }] = useState(() => ({
    result: new URLSearchParams(window.location.search).get('sub'),
    at: window.location.pathname,
  }));
  useEffect(() => {
    if (!result) return;
    const say = words(at);
    const url = new URL(window.location.href);
    url.searchParams.delete('sub');
    window.history.replaceState(null, '', url.pathname + url.search);
    if (result === 'cancel') toast(say.cancelled);
    if (result !== 'success') return;
    const giveUpAt = Date.now() + 20_000;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      const paid = await look().catch(() => false);
      if (stopped) return;
      if (paid) {
        toast.success(say.paid);
        onPaid();
      } else if (Date.now() > giveUpAt) toast(say.slow);
      else timer = setTimeout(ask, 1500);
    };
    let stopped = false;
    void ask();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // Once, on arriving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  return null;
}

/* ── Boxes ──────────────────────────────────────────────────────────────── */

export function BillBox({ title, chip, className, children }: { title: string; chip?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn(CARD, 'p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[14px] font-semibold leading-5">{title}</h2>
        {chip}
      </div>
      {children}
    </section>
  );
}

export function PricingTicks({ title, lines }: { title: string; lines: (string | null | false)[] }) {
  return (
    <BillBox title={title}>
      <ul className="space-y-2 text-[13px] leading-[18px] text-[#4b4f4f]">
        {lines.map(
          (line) =>
            line && (
              <li key={line} className="flex gap-2">
                <Check className="mt-px h-4 w-4 shrink-0 text-[#117a46]" aria-hidden /> {line}
              </li>
            ),
        )}
      </ul>
    </BillBox>
  );
}

/** The card everything on ProDesk is paid with. `without` says when one is needed. */
export function CardBox({ brandId, without }: { brandId: string; without: string }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const card = useQuery(trpc.shortLinks.paymentMethod.queryOptions({ brandId }));
  const start = useMutation({ ...trpc.shortLinks.createSetupIntent.mutationOptions(), onError: (e) => toastError(e) });
  const use = useMutation({
    ...trpc.shortLinks.setDefaultPaymentMethod.mutationOptions(),
    onSuccess: () => {
      toast.success('Card saved');
      start.reset();
      void qc.invalidateQueries(trpc.shortLinks.paymentMethod.pathFilter());
    },
    onError: (e) => toastError(e),
  });
  const secret = start.data?.clientSecret;

  return (
    <BillBox title="Card">
      {card.isLoading ? (
        <Grey className="h-11" />
      ) : card.data ? (
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-12 shrink-0 place-items-center rounded-[6px] border border-[#e2e4e5]">
            <CreditCard className="h-5 w-5 text-[#4b4f4f]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 text-[13.5px] leading-5">
            <p className="font-medium">
              <span className="capitalize">{card.data.brand}</span> •••• {card.data.last4}
            </p>
            <p className="text-[12px] text-[#5b6060]">
              Expires {String(card.data.expMonth).padStart(2, '0')}/{String(card.data.expYear).slice(-2)}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-[13px] leading-[19px] text-[#5b6060]">
          {card.isError ? 'We couldn’t look up your card. Try again in a minute.' : `No card yet. ${without}`}
        </p>
      )}
      {STRIPE_PUBLISHABLE_KEY ? (
        <Btn look="outline" className="mt-4" disabled={start.isPending || card.isLoading} onClick={() => start.mutate({ brandId })}>
          {start.isPending ? 'Opening…' : card.data ? 'Use another card' : 'Add a card'}
        </Btn>
      ) : (
        <p className="mt-3 text-[12px] text-[#6c7272]">Adding cards isn’t switched on yet.</p>
      )}
      {secret && STRIPE_PUBLISHABLE_KEY && (
        <Modal title="Card details" onClose={() => start.reset()} className="max-w-[440px]">
          <div className="p-5">
            <StripeCardSetup
              publishableKey={STRIPE_PUBLISHABLE_KEY}
              clientSecret={secret}
              submitClassName={buttonClass('app', 'mt-4 h-11 w-full')}
              submitLabel="Save card"
              onSaved={async (paymentMethodId) => {
                await use.mutateAsync({ brandId, paymentMethodId }).catch(() => {});
              }}
              onError={(message) => toast.error(message)}
            />
          </div>
        </Modal>
      )}
    </BillBox>
  );
}

/** This app's subscription, the one that counts if there have been several. */
export function useAppPlan(brandId: string, featureKey: FeatureKey) {
  const trpc = useTRPC();
  const { data: held } = useQuery(trpc.featureSubscriptions.myForBrand.queryOptions({ brandId }));
  const subs = held?.subscriptions.filter((s) => s.featureKeys.includes(featureKey));
  return { sub: subs?.find((s) => s.active) ?? subs?.[0], loaded: !!held };
}

/** Starting, stopping and picking the app's subscription back up. */
export function PlanBox({
  app,
  brandId,
  plan: { sub, loaded },
  isOwner,
  timeZone,
  priceId,
  words,
  onChanged,
}: {
  app: DeskApp;
  brandId: string;
  plan: ReturnType<typeof useAppPlan>;
  isOwner: boolean;
  timeZone: string;
  /** What "Start now" begins with. Null = not for sale yet. */
  priceId: string | null;
  words: { running: string; ending: string; ended: string; unstarted: string; stopping: (until: string) => string; started: string };
  onChanged: () => void;
}) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { name } = PRODESK_APPS[app];
  const until = sub?.currentPeriodEnd ? dayMonth(sub.currentPeriodEnd, timeZone) : null;
  const done = (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      onChanged();
    },
    onError: (e: unknown) => toastError(e),
  });
  const stop = useMutation({
    ...trpc.featureSubscriptions.cancel.mutationOptions(),
    ...done(until ? `${name} stops on ${until}` : `${name} stops at the end of this month`),
  });
  const resume = useMutation({ ...trpc.featureSubscriptions.resume.mutationOptions(), ...done(`${name} carries on as before`) });
  const start = useMutation({
    ...trpc.featureSubscriptions.checkout.mutationOptions(),
    onSuccess: ({ url }) => {
      if (url) return goToPayment(url);
      toast.success(words.started);
      onChanged();
    },
    onError: (e) => toastError(e),
  });
  const askStop = async () => {
    const sure = await confirm({
      title: `Stop paying for ${name}?`,
      description: words.stopping(until ?? 'the end of the period you’ve paid for'),
      confirmLabel: 'Stop paying',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (sure && sub) stop.mutate({ subscriptionId: sub.id });
  };

  return (
    <BillBox
      title="Plan"
      chip={
        sub?.active ? (
          <Chip tone={sub.cancelAtPeriodEnd ? 'amber' : 'green'}>{sub.cancelAtPeriodEnd ? `Ends ${until ?? 'soon'}` : 'Active'}</Chip>
        ) : (
          loaded && <Chip>{sub ? 'Ended' : 'Not started'}</Chip>
        )
      }
    >
      {!loaded ? (
        <Grey className="h-11" />
      ) : sub?.active ? (
        <>
          <p className="text-[13px] leading-[19px] text-[#5b6060]">{sub.cancelAtPeriodEnd ? words.ending : words.running}</p>
          {!isOwner ? (
            <p className="mt-3 text-[12px] text-[#6c7272]">Only the owner can stop or restart it.</p>
          ) : sub.cancelAtPeriodEnd ? (
            <Btn look="app" className="mt-4" disabled={resume.isPending} onClick={() => resume.mutate({ subscriptionId: sub.id })}>
              Carry on with {name}
            </Btn>
          ) : (
            <Btn look="outline" className="mt-4" disabled={stop.isPending} onClick={() => void askStop()}>
              Stop paying for {name}
            </Btn>
          )}
        </>
      ) : (
        <>
          <p className="text-[13px] leading-[19px] text-[#5b6060]">{sub ? words.ended : words.unstarted}</p>
          {priceId && (
            <Btn
              look="outline"
              className="mt-4"
              disabled={start.isPending}
              onClick={() =>
                start.mutate({
                  brandId,
                  priceId,
                  ...(app === 'sigkitt' && { pendingEnableBrandId: brandId }),
                  successUrl: paidReturnUrl(app, '/billing', 'success'),
                  cancelUrl: paidReturnUrl(app, '/billing', 'cancel'),
                })
              }
            >
              {start.isPending ? 'Opening…' : 'Start now'}
            </Btn>
          )}
        </>
      )}
    </BillBox>
  );
}

/* ── Invoices ───────────────────────────────────────────────────────────── */

const MONTH = { month: 'short', year: 'numeric' } as const;
/** How Stripe names an invoice's state, and how people do. */
const INVOICE_STATE: Record<string, { name: string; tone: 'green' | 'amber' | 'red' | 'grey' }> = {
  paid: { name: 'Paid', tone: 'green' },
  open: { name: 'To pay', tone: 'amber' },
  uncollectible: { name: 'Not paid', tone: 'red' },
  void: { name: 'Cancelled', tone: 'grey' },
  draft: { name: 'Being made', tone: 'grey' },
};

export function InvoiceList({
  invoices,
  failed,
  onRetry,
  empty,
  timeZone,
  className,
}: {
  /** Undefined while they load. */
  invoices: RouterOutputs['shortLinks']['invoices'] | undefined;
  failed: boolean;
  onRetry: () => void;
  empty: string;
  timeZone: string;
  className?: string;
}) {
  const columns = 'grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 md:grid-cols-[minmax(0,1.4fr)_1fr_1fr_110px_40px]';
  if (failed) {
    return (
      <Note
        tone="red"
        className={className}
        title="We couldn’t load your invoices"
        action={
          <button type="button" className="min-h-9 font-semibold hover:underline" onClick={onRetry}>
            Try again
          </button>
        }
      />
    );
  }
  if (!invoices) return <Grey className={cn('h-[120px]', className)} />;
  if (!invoices.length) {
    return (
      <section className={cn(CARD, className)}>
        <Empty icon={<ReceiptText />} title="No invoices yet" className="py-10">
          {empty}
        </Empty>
      </section>
    );
  }
  return (
    <section aria-label="Invoices" className={cn(CARD, 'overflow-hidden', className)}>
      <div className={cn(EYEBROW, columns, 'border-b border-[#eceeee] bg-[#fafbfb] py-2.5 max-md:hidden')}>
        <span>Invoice</span>
        <span>Period</span>
        <span className="text-right">Amount</span>
        <span>Status</span>
        <span />
      </div>
      <ul className="divide-y divide-[#f0f2f2]">
        {invoices.map((inv) => {
          const period = new Date(inv.periodStart ?? inv.created ?? Date.now()).toLocaleDateString('en-AU', { ...MONTH, timeZone });
          const state = INVOICE_STATE[inv.status] ?? { name: inv.status, tone: 'grey' as const };
          const file = inv.pdfUrl ?? inv.hostedUrl;
          const Icon = inv.pdfUrl ? Download : ExternalLink;
          return (
            <li key={inv.id} className={cn(columns, 'min-h-[52px] py-2 text-[13px]')}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{inv.number}</span>
                <span className="block text-[12px] text-[#6c7272] md:hidden">
                  {period} · {state.name}
                </span>
              </span>
              <span className="max-md:hidden">{period}</span>
              <span className="text-right font-medium">{formatPrice(inv.amount, inv.currency)}</span>
              <span className="max-md:hidden">
                <Chip tone={state.tone}>{state.name}</Chip>
              </span>
              {file ? (
                <a
                  href={file}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${inv.pdfUrl ? 'Download' : 'Open'} invoice ${inv.number}`}
                  className="grid h-9 w-9 place-items-center rounded-[6px] text-[#4b4f4f] outline-none hover:bg-[#eceeee] focus-visible:ring-2 focus-visible:ring-[#121414]"
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </a>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
