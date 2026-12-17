import { ArrowRight, Check, X } from '@shared/components/icons';
import { formatPrice } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { useAppPrices } from '@shared/auth/desk/layout';
import type { DeskApp } from '@server/modules/desk/apps';
import { ABOUT } from './apps';
import { AddeyArt, SigkittArt } from '@shared/components/prodesk/app-art';
import { Btn, IconBtn, Modal } from '@shared/components/prodesk/ui';
import type { appState } from './use-desk';

const GROUND: Record<DeskApp, string> = {
  addey: 'linear-gradient(150deg,#d9f0fb,#7fcdf0)',
  sigkitt: 'linear-gradient(150deg,#efe6fa,#b48de0)',
};

/** "What is this app?" before opening it for the first time. */
export function AboutApp({
  app,
  canAdd,
  state,
  onOpen,
  onClose,
}: {
  app: DeskApp;
  /** Only the brand's admins may add an app. */
  canAdd: boolean;
  state: ReturnType<typeof appState>;
  onOpen: () => void;
  onClose: () => void;
}) {
  const info = PRODESK_APPS[app];
  const { ticks, unit, price: priceKey } = ABOUT[app];
  const price = useAppPrices()?.[priceKey];
  return (
    <Modal title={`About ${info.name}`} bare onClose={onClose} className="max-w-[760px]">
      <div className="grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]">
        <div className="grid place-items-center overflow-hidden py-6" style={{ background: GROUND[app] }}>
          {app === 'addey' ? <AddeyArt /> : <SigkittArt />}
        </div>
        <div className="relative p-6">
          <IconBtn label="Close" onClick={onClose} className="absolute right-3 top-3">
            <X className="h-4 w-4" />
          </IconBtn>
          <div className="flex items-center gap-3 pr-8">
            <AppTile app={app} className="h-11 w-11" />
            <div>
              <h2 className="text-[17px] font-semibold leading-6">
                {info.name} – {info.kind}
              </h2>
              <p className="text-[12px] text-[#6c7272]">by ProDesk</p>
            </div>
          </div>
          <p className="mt-4 text-[14px] leading-5 text-[#4b4f4f]">{info.blurb}</p>
          <ul className="mt-4 space-y-2">
            {ticks.map((t) => (
              <li key={t} className="flex items-start gap-2 text-[13px] leading-[18px]">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#117a46]" strokeWidth={2.5} /> {t}
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-[#eceeee] pt-4 text-[13px] text-[#4b4f4f]">
            <b className="font-semibold text-[#121414]">Free to build.</b>{' '}
            {price && `${formatPrice(price.amount, price.currency)} per ${unit} a month. Cancel any time.`}
          </p>
          <div className="mt-4 flex gap-2">
            {state === 'added' || (state === 'available' && canAdd) ? (
              <Btn onClick={onOpen} className="max-md:w-full">
                Open {info.name} <ArrowRight className="h-3.5 w-3.5" />
              </Btn>
            ) : (
              <p className="text-[12.5px] text-[#6c7272]">
                {state === 'no-access'
                  ? `Your brand uses ${info.name}, but your access doesn’t include it yet. Ask the owner or an admin.`
                  : `Ask the owner or an admin to add ${info.name}.`}
              </p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
