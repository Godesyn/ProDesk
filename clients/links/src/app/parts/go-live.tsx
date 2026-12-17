import { createContext, useContext, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Power } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { goToPayment, paidReturnUrl } from '@shared/components/prodesk/billing';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import type { QrConfig } from '@shared/components/prodesk/code-qr';
import { PARKING_DAYS } from '@server/modules/short-links/code-state';
import { qrRisks } from '@server/modules/short-links/qr-scan';
import { useAddey } from '../addey';
import { bareUrl, dayMonth } from '../format';
import { useLinksInvalidate } from '../use-invalidate';
import { Note, Row } from '@shared/components/prodesk/page';

/** A code that can be switched on or off. */
export interface Switchable {
  id: string;
  kind: 'link' | 'campaign';
  nickname: string | null;
  slug: string;
  destinationUrl: string | null;
  qrConfig: QrConfig | null;
}

interface GoLive {
  switchOn: (code: Switchable) => void;
  switchOff: (code: Switchable) => Promise<void>;
  /** The code being changed right now. */
  busy: string | null;
}

const Ctx = createContext<GoLive | null>(null);
export const useGoLive = () => useContext(Ctx)!;

export const codePath = (code: Pick<Switchable, 'id' | 'kind'>) => `/${code.kind === 'campaign' ? 'campaigns' : 'links'}/${code.id}`;
export const codeName = (code: Pick<Switchable, 'nickname' | 'slug'>) => code.nickname || code.slug;

/** Switching a code on costs money, so wherever it happens the same window says what. */
export function GoLiveProvider({ children }: { children: ReactNode }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { afterCampaignChange } = useLinksInvalidate();
  const [asking, setAsking] = useState<Switchable | null>(null);
  const toggle = useMutation({
    ...trpc.shortLinks.toggleActive.mutationOptions(),
    onSuccess: afterCampaignChange,
    onError: (e) => toastError(e),
  });

  const switchOff = async (code: Switchable) => {
    const sure = await confirm({
      title: `Switch off “${codeName(code)}”?`,
      description: `People who scan it will see a “paused” page, and you stop paying while it’s off. Codes that stay off for ${PARKING_DAYS} days are deleted.`,
      confirmLabel: 'Switch off',
      cancelLabel: 'Keep it on',
    });
    if (sure) toggle.mutate({ id: code.id, isActive: false }, { onSuccess: () => toast.success(`“${codeName(code)}” is off`) });
  };

  return (
    <Ctx.Provider value={{ switchOn: setAsking, switchOff, busy: toggle.isPending ? toggle.variables.id : null }}>
      {children}
      {asking && (
        <SwitchOn
          code={asking}
          busy={toggle.isPending}
          onClose={() => setAsking(null)}
          onConfirm={() =>
            toggle.mutate(
              { id: asking.id, isActive: true },
              {
                onSuccess: () => {
                  toast.success(`“${codeName(asking)}” is live`);
                  setAsking(null);
                },
              },
            )
          }
        />
      )}
    </Ctx.Provider>
  );
}

function SwitchOn({ code, busy, onClose, onConfirm }: { code: Switchable; busy: boolean; onClose: () => void; onConfirm: () => void }) {
  const trpc = useTRPC();
  const { brand, entitlement, price, free, seesMoney, overview } = useAddey();
  const [, navigate] = useLocation();
  const { afterBillingChange, afterCampaignChange } = useLinksInvalidate();

  const isCampaign = code.kind === 'campaign';
  const name = codeName(code);
  const monthly = isCampaign ? price.campaign : price.link;
  const unreadable = qrRisks(code.qrConfig ?? {}).blocking;
  const paid = entitlement.entitled && !free;
  const needsCard = !entitlement.entitled && !free;

  const check = useQuery({
    ...trpc.addey.checkDestination.queryOptions({ brandId: brand.id, url: code.destinationUrl ?? '' }),
    // A campaign's pages are checked on its own review step.
    enabled: !isCampaign && !!code.destinationUrl && !unreadable,
    retry: false,
  });
  const card = useQuery({
    ...trpc.shortLinks.paymentMethod.queryOptions({ brandId: brand.id }),
    enabled: paid && seesMoney,
    retry: false, // not everyone who sees the bill may see the card
  });

  const checkout = useMutation({
    ...trpc.featureSubscriptions.checkout.mutationOptions(),
    onSuccess: ({ url }) => {
      if (url) return goToPayment(url);
      toast.success(`“${name}” is live`);
      afterBillingChange();
      afterCampaignChange();
      onClose();
    },
    onError: (e) => toastError(e),
  });
  const pay = () => {
    const priceId = isCampaign ? entitlement.campaignPriceId : entitlement.priceId;
    if (!priceId) return toast.error('Going live isn’t open yet. Your draft is safe.');
    checkout.mutate({
      brandId: brand.id,
      priceId,
      pendingEnableLinkId: code.id,
      successUrl: paidReturnUrl('addey', codePath(code), 'success'),
      cancelUrl: paidReturnUrl('addey', codePath(code), 'cancel'),
    });
  };

  const ask = useMutation({
    ...trpc.addey.askToGoLive.mutationOptions(),
    onSuccess: () => {
      toast.success(`We’ve told ${owner}`);
      onClose();
    },
    onError: (e) => toastError(e),
  });
  const owner = overview.ownerFirstName ?? 'the owner';

  const title = unreadable
    ? 'Phones may not scan this code'
    : !needsCard
      ? `Switch on “${name}”?`
      : seesMoney
        ? 'Add a card to go live'
        : `Ask ${owner} to go live`;
  const note = unreadable
    ? 'Its colours are too pale against the background. Pick darker ones first, so nothing unreadable gets printed.'
    : !needsCard
      ? isCampaign
        ? 'Your QR goes live and starts following its schedule straight away.'
        : 'Your QR goes live and starts sending people to your page straight away.'
      : seesMoney
        ? `“${name}” costs ${monthly ?? 'a small amount'} a month while it’s live. Drafts stay free.`
        : `“${name}” costs ${monthly ?? 'a small amount'} a month while it’s live, and only the owner or an admin can add a card. Your draft is saved.`;

  return (
    <Modal title={title} bare onClose={onClose} className="max-w-[420px]">
      <div className="p-6">
        <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-[#e3f4fd] text-[#0e8fc7]">
          <Power className="h-5 w-5" aria-hidden />
        </span>
        <h2 className="mt-4 text-[19px] font-semibold leading-6" aria-hidden>
          {title}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-5 text-[#5b6060]">{note}</p>

        {!unreadable && (
          <dl className="mt-4 divide-y divide-[#eceeee] rounded-[10px] border border-[#e2e4e5] px-3.5">
            {!isCampaign && code.destinationUrl && <Row label="Opens">{bareUrl(code.destinationUrl)}</Row>}
            <Row label={isCampaign ? 'Live campaign' : 'Live code'}>{free ? 'Free during the beta' : monthly ? `${monthly} / month` : '—'}</Row>
            {paid && (
              <Row label="First charge">
                {overview.nextInvoiceOn && seesMoney ? `On your ${dayMonth(overview.nextInvoiceOn, overview.timeZone)} invoice` : 'On the next invoice'}
              </Row>
            )}
            {paid && card.data && (
              <Row label="Paid with">
                <span className="capitalize">{card.data.brand}</span> •••• {card.data.last4}
              </Row>
            )}
          </dl>
        )}

        {check.isFetching && (
          <p role="status" className="mt-3 text-[12.5px] text-[#6c7272]">
            Checking that the page opens…
          </p>
        )}
        {check.data && check.data.state !== 'ok' && (
          <Note tone="amber" className="mt-3" title={check.data.state === 'slow' ? 'This page is slow to answer' : 'This page isn’t opening'}>
            {check.data.state === 'slow'
              ? 'It may still be fine. Try it on your phone before you print.'
              : `We tried it: ${check.data.reason}. You can still go live, but people will land on a page that doesn’t work.`}
          </Note>
        )}

        {!unreadable && !free && (
          <p className="mt-3 text-[12px] leading-[17px] text-[#6c7272]">
            Switch it off any time and you stop paying. Codes that are off show a friendly “paused” page and are deleted after {PARKING_DAYS} days.
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            {needsCard && !unreadable ? 'Keep as draft' : 'Not now'}
          </Btn>
          {unreadable ? (
            <Btn
              look="app"
              className="max-md:h-11"
              onClick={() => {
                onClose();
                navigate(`${codePath(code)}?style`);
              }}
            >
              Change the colours
            </Btn>
          ) : !needsCard ? (
            <Btn look="app" className="max-md:h-11" disabled={busy} onClick={onConfirm}>
              {busy ? 'Switching on…' : `Switch on${!free && monthly ? ` · ${monthly}/mo` : ''}`}
            </Btn>
          ) : seesMoney ? (
            <Btn look="app" className="max-md:h-11" disabled={checkout.isPending} onClick={pay}>
              {checkout.isPending ? 'One moment…' : 'Add card & go live'}
            </Btn>
          ) : (
            <Btn look="app" className="max-md:h-11" disabled={ask.isPending} onClick={() => ask.mutate({ linkId: code.id })}>
              {ask.isPending ? 'Sending…' : `Ask ${owner}`}
            </Btn>
          )}
        </div>
      </div>
    </Modal>
  );
}
