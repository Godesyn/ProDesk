import { useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck } from '@shared/components/icons';
import { EMAIL_APP_NAMES, type EmailApp } from '@server/modules/signatures/install-status';
import { useTRPC } from '@shared/lib/trpc';
import { Note, PageHead } from '@shared/components/prodesk/page';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { ChecksCard, useChecks } from '../parts/checks';
import { drawnData } from '../parts/drawn';
import { Installer } from '../parts/installer';
import { BackTo, Steps } from '../parts/pieces';
import { EmailFrame } from '../parts/preview';
import { useSigkitt, type Version } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

export function InstallPage({ version }: { version: Version }) {
  const trpc = useTRPC();
  const { brand, mine, looks, overview, price, free, isAdmin, timeZone } = useSigkitt();
  const { afterVersionChange, afterTeamChange } = useSigkittInvalidate();
  const prepare = useMutation(trpc.sigkitt.install.prepare.mutationOptions());
  const confirm = useMutation(trpc.sigkitt.install.confirm.mutationOptions());
  const emailMe = useMutation(trpc.sigkitt.install.emailMe.mutationOptions());
  const [anyway, setAnyway] = useState(false);
  const [done, setDone] = useState<EmailApp | null>(null);

  const path = `/signatures/${version.id}`;
  const content = useMemo(() => ({ ...mine.design, ...version.content, email: looks.user.email }), [mine.design, version.content, looks.user.email]);
  const plain = useMemo(() => drawnData(content), [content]);
  const shown = useMemo(() => drawnData(content, mine.campaign), [content, mine.campaign]);
  const { checks, busy } = useChecks(brand.id, `${version.id}:${+version.updatedAt}`, content, mine, timeZone);
  const bad = checks.filter((c) => c.verdict === 'bad');
  // Without a name there is nothing to copy; a broken link is their own call.
  const impossible = !content.fullName;

  // One line in the list per person, however often they press "Copy".
  const line = useRef<Promise<{ memberId: string; departmentId: string }>>();
  const ready = async () => {
    line.current ??= prepare.mutateAsync({ brandId: brand.id, versionId: version.id });
    try {
      const { memberId, departmentId } = await line.current;
      if (!overview.onTheList) void afterTeamChange();
      return { brandId: brand.id, memberId, departmentId };
    } catch (e) {
      line.current = undefined;
      throw e;
    }
  };

  return (
    <>
      <BackTo href={path}>Back to editor</BackTo>
      <Steps at={4} />
      <PageHead title="Install your signature" sub="Step 4 of 4 · Where do you send email from? We’ll copy the right format and show the steps." />
      <Installer
        data={plain}
        ready={ready}
        blocked={busy || impossible || (bad.length > 0 && !anyway)}
        onInstalled={async (app) => {
          await ready();
          await confirm.mutateAsync({ brandId: brand.id, versionId: version.id, app });
          await Promise.all([afterVersionChange(), afterTeamChange()]);
          setDone(app);
        }}
        emailSteps={() => emailMe.mutateAsync({ brandId: brand.id })}
        note={
          <>
            <ChecksCard checks={checks} path={path} />
            {bad.length > 0 && !busy && !anyway && (
              <Note
                tone="amber"
                action={
                  !impossible && (
                    <Btn look="outline" onClick={() => setAnyway(true)}>
                      Install anyway
                    </Btn>
                  )
                }
              >
                {impossible ? 'Add your name before you install it.' : 'A broken link sends people to an error page from every email you send.'}
              </Note>
            )}
            {isAdmin && !overview.onTheList && price && !free && (
              <Note tone="blue">
                Your own signature counts as one seat, {price} a month{overview.money?.needsCard ? ' once a card is added' : ''}.
              </Note>
            )}
          </>
        }
        aside={
          <div className="rounded-[14px] bg-[var(--app-pale)] p-4 lg:sticky lg:top-4">
            <p className="mb-3 text-[12.5px] font-medium">What people see</p>
            <EmailFrame data={shown} />
          </div>
        }
      />
      {done && <Done app={done} name={content.fullName!} campaign={plain.campaignBanner ? mine.campaign?.name : undefined} />}
    </>
  );
}

function Done({ app, name, campaign }: { app: EmailApp; name: string; campaign?: string }) {
  const [, navigate] = useLocation();
  const { brand, manages } = useSigkitt();
  return (
    <Modal title="Your signature is installed" bare onClose={() => navigate('/')} className="max-w-[420px]">
      <div className="flex flex-col items-center p-6 text-center">
        <CircleCheck className="h-12 w-12 text-[#117a46]" strokeWidth={1.6} aria-hidden />
        <h2 className="mt-3 text-[18px] font-semibold leading-6">Your signature is installed</h2>
        <p className="mt-1 text-[12.5px] text-[#6c7272]">
          {name} · {EMAIL_APP_NAMES[app]}
        </p>
        <p className="mt-3 text-[13.5px] leading-5 text-[#4b4f4f]">
          New emails carry the {brand.name} signature{campaign ? ` and the live ${campaign} banner` : ''}. If you change the design later, copy it again.
        </p>
        <div className="mt-5 flex w-full flex-col gap-2">
          {manages && (
            <Btn look="app" className="h-11" onClick={() => navigate('/team')}>
              Send install links to my team
            </Btn>
          )}
          <Btn look={manages ? 'outline' : 'app'} className="h-11" onClick={() => navigate('/')}>
            Go to my signatures
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
