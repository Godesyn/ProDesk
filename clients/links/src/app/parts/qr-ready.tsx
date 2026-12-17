import { Check } from '@shared/components/icons';
import { Btn } from '@shared/components/prodesk/ui';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { shortDisplay } from '../format';
import { downloadQr, shareQr } from './actions';

interface Code {
  slug: string;
  qrConfig: QrConfig | null;
  isActive: boolean;
}

/** Phone only: the code you just made, full screen, ready to save or send. */
export function QrReady({ code, onDone }: { code: Code; onDone: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-5 overflow-y-auto bg-white p-6 text-center md:hidden">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-[#2fbdf5] text-white">
        <Check className="h-8 w-8" strokeWidth={2.5} aria-hidden />
      </span>
      <div>
        <h2 className="text-[22px] font-semibold leading-7">Your QR code is ready</h2>
        <p className="mt-1 break-all text-[14px] text-[#0e7ca8]">{shortDisplay(code.slug)}</p>
      </div>
      <CodeQr slug={code.slug} config={code.qrConfig} size={190} />
      <p className="max-w-[280px] text-[13px] leading-[19px] text-[#6c7272]">
        {code.isActive
          ? 'It’s live. Print it, and change where it goes whenever you like.'
          : 'It’s switched off and free. Switch it on when you’re ready to print.'}
      </p>
      <div className="grid w-full max-w-[320px] grid-cols-2 gap-2">
        <Btn look="outline" className="h-11" onClick={() => void downloadQr(code.slug, code.qrConfig, 'png')}>
          Save PNG
        </Btn>
        <Btn look="outline" className="h-11" onClick={() => void shareQr(code.slug, code.qrConfig)}>
          Share
        </Btn>
        <Btn look="app" className="col-span-2 h-11" onClick={onDone}>
          Done
        </Btn>
      </div>
    </div>
  );
}
