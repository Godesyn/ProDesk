/** A new signature of your own: a layout, then colours. Everything else comes after. */
import { useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import type { SignatureContent } from '@server/modules/signatures/content';
import { PageHead } from '@shared/components/prodesk/page';
import { Btn } from '@shared/components/prodesk/ui';
import { BrandKitList, KIT_FIELDS } from '../parts/brand-kit';
import { Thumb, drawnData } from '../parts/drawn';
import { myDetails } from '../parts/my-details';
import { BackButton, BackTo, COLUMNS, GenerateLink, Steps } from '../parts/pieces';
import { valueOf } from '../parts/studio';
import { TemplateGrid, example, withTemplate } from '../parts/templates';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

export function NewSignaturePage() {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const sigkitt = useSigkitt();
  const { brand, mine, looks } = sigkitt;
  const { afterVersionChange } = useSigkittInvalidate();
  const [step, setStep] = useState<'template' | 'colours'>('template');
  const [own, setOwn] = useState<SignatureContent>(() => myDetails(sigkitt));
  const create = useMutation(
    trpc.sigkitt.versions.save.mutationOptions({
      onSuccess: async ({ id }) => {
        await afterVersionChange();
        navigate(`/signatures/${id}`, { replace: true });
      },
      onError: (e) => toastError(e),
    }),
  );

  const content = { ...mine.design, email: looks.user.email, ...own };
  const template = valueOf(content, 'template');
  const put = (part: SignatureContent) => setOwn((now) => ({ ...now, ...part }));
  const back = () => setOwn((now) => Object.fromEntries(Object.entries(now).filter(([field]) => !KIT_FIELDS.some((k) => k === field))));
  const save = (next: SignatureContent) => create.mutate({ brandId: brand.id, content: next });

  if (step === 'template') {
    return (
      <>
        <BackTo href="/" />
        <Steps at={1} />
        <PageHead title="Choose a template" sub="Step 1 of 4 · Your details carry over if you switch later.">
          <GenerateLink />
        </PageHead>
        <TemplateGrid data={drawnData(content)} value={template} onPick={(next) => put(withTemplate(next, content.photoUrl))} />
        <Bar>
          <Btn look="app" className="h-11 max-md:w-full md:px-6" onClick={() => setStep('colours')}>
            Confirm
          </Btn>
        </Bar>
      </>
    );
  }

  const name = `${brand.name} brand`;
  const isBrand = KIT_FIELDS.every((field) => valueOf(content, field) === valueOf(mine.design, field));
  return (
    <>
      <BackButton onClick={() => setStep('template')} />
      <Steps at={1} />
      <PageHead title="Brand kit" sub="Step 1 of 4 · Your colours fill every template. You can change them later." />
      <div className={COLUMNS}>
        <BrandKitList content={content} brand={{ name, from: 'from your ProDesk brand profile', content: mine.design }} onBrand={back} onSet={put} />
        <aside aria-label="Examples" className="h-fit space-y-3 rounded-[14px] bg-[var(--app-pale)] p-4">
          {([template, template === 'modern' ? 'classic' : 'modern'] as const).map((id) => (
            <Thumb key={id} data={example(drawnData(content), id)} width={520} className="h-[170px] rounded-[10px] bg-white" />
          ))}
        </aside>
      </div>
      <Bar>
        {!isBrand && (
          <Btn look="outline" className="h-11 max-md:flex-1" disabled={create.isPending} onClick={back}>
            Use {brand.name}
          </Btn>
        )}
        <Btn look="app" className="h-11 max-md:flex-1 md:px-6" disabled={create.isPending} onClick={() => save(own)}>
          {create.isPending ? 'Getting it ready…' : isBrand ? `Continue with ${brand.name}` : 'Continue'}
        </Btn>
      </Bar>
    </>
  );
}

/** What comes next. On a phone it stays at the bottom. */
const Bar = ({ children }: { children: ReactNode }) => (
  <div className="mt-6 flex justify-end gap-2 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-4 max-md:border-t max-md:border-[#eceeee] max-md:bg-white max-md:px-4 max-md:py-3">
    {children}
  </div>
);
