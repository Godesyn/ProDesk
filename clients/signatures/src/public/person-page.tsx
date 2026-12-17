/** Where someone's install link goes: check your own details, then copy the signature into your email. */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck } from '@shared/components/icons';
import type { RouterOutputs } from '@server/trpc/router';
import { JOB_TITLE_MAX } from '@server/modules/signatures/checks';
import { personContent } from '@server/modules/signatures/content';
import { EMAIL_APP_NAMES, type EmailApp } from '@server/modules/signatures/install-status';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { Note, PageHead, Text } from '@shared/components/prodesk/page';
import { Btn } from '@shared/components/prodesk/ui';
import { drawnData } from '../app/parts/drawn';
import { Installer } from '../app/parts/installer';
import { BackButton, COLUMNS, PictureField } from '../app/parts/pieces';
import { toUpload } from '../app/parts/pictures';
import { EmailFrame } from '../app/parts/preview';
import { lookFor } from '../app/sigkitt';
import { PublicFrame, PublicWait } from './frame';

type Mine = RouterOutputs['sigkitt']['person']['get'];

export function PersonPage({ installKey }: { installKey: string }) {
  const trpc = useTRPC();
  const mine = useQuery({
    ...trpc.sigkitt.person.get.queryOptions({ key: installKey }),
    retry: false,
    // What they're typing must not be swept away when they come back from their email.
    refetchOnWindowFocus: false,
  });
  if (!mine.data) return <PublicWait error={mine.error} onRetry={() => void mine.refetch()} />;
  return (
    <PublicFrame title={`Your ${mine.data.brandName} signature`} brand={{ name: mine.data.brandName, logoUrl: mine.data.brandLogoUrl }}>
      <Mine installKey={installKey} mine={mine.data} />
    </PublicFrame>
  );
}

function Mine({ installKey: key, mine }: { installKey: string; mine: Mine }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { person, brandName, department, banner } = mine;
  const [step, setStep] = useState<'details' | 'install' | 'done'>('details');
  const [app, setApp] = useState<EmailApp | null>(null);
  const before = {
    fullName: person.fullName,
    jobTitle: person.jobTitle ?? '',
    phone: person.phone ?? '',
    mobile: person.mobile ?? '',
    linkedin: person.linkedin ?? '',
    photoUrl: person.photoUrl ?? '',
  };
  const [d, setD] = useState(before);
  const put = (part: Partial<typeof d>) => setD((now) => ({ ...now, ...part }));
  const changed = JSON.stringify(d) !== JSON.stringify(before);

  const refresh = () => qc.invalidateQueries(trpc.sigkitt.person.get.pathFilter());
  const save = useMutation(trpc.sigkitt.person.save.mutationOptions());
  const upload = useMutation(trpc.sigkitt.person.uploadPhoto.mutationOptions());
  const installed = useMutation(trpc.sigkitt.person.installed.mutationOptions());

  const content = useMemo(
    () => ({ ...personContent(lookFor(department.look, mine.disclaimerOn), person), ...d, ...(d.photoUrl && !person.photoUrl && { showPhoto: true }) }),
    [department.look, mine.disclaimerOn, person, d],
  );
  const plain = useMemo(() => drawnData(content), [content]);
  const shown = useMemo(() => drawnData(content, banner), [content, banner]);
  const long = d.jobTitle.length > JOB_TITLE_MAX;
  const first = person.fullName.split(' ')[0];

  const next = async () => {
    try {
      if (changed) {
        await save.mutateAsync({ key, details: d });
        await refresh();
      }
      setStep('install');
      scrollTo(0, 0);
    } catch (e) {
      toastError(e);
    }
  };
  const preview = (
    <div className="h-fit rounded-[14px] bg-[var(--app-pale)] p-4 lg:sticky lg:top-4">
      <p className="mb-3 text-[12.5px] font-medium">What people see</p>
      <EmailFrame data={shown} />
    </div>
  );

  if (step === 'done') {
    return (
      <div className="mx-auto max-w-[460px] pt-8 text-center">
        <CircleCheck className="mx-auto h-12 w-12 text-[#117a46]" strokeWidth={1.6} aria-hidden />
        <h1 className="mt-3 text-[24px] font-semibold leading-8">All set, {first}</h1>
        <p className="mt-2 text-[14px] leading-[22px] text-[#4b4f4f]">
          New emails{app && app !== 'other' ? ` from ${EMAIL_APP_NAMES[app]}` : ''} carry your {brandName} signature. Send yourself one to see it. If the design changes later, we’ll
          email you to copy it again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Btn look="outline" onClick={() => setStep('install')}>
            Add it to another email app
          </Btn>
          <Btn look="outline" onClick={() => setStep('details')}>
            Change my details
          </Btn>
        </div>
      </div>
    );
  }
  if (step === 'install') {
    return (
      <>
        <BackButton onClick={() => setStep('details')} />
        <PageHead title="Put it in your email" sub="Where do you write your emails? We copy the right format and show you the steps." />
        <Installer
          data={plain}
          ready={async () => ({ brandId: mine.brandId, memberId: mine.id, departmentId: department.id })}
          onInstalled={async (to) => {
            await installed.mutateAsync({ key, app: to });
            void refresh();
            setApp(to);
            setStep('done');
            scrollTo(0, 0);
          }}
          aside={preview}
        />
      </>
    );
  }
  return (
    <>
      <PageHead title={`Hi ${first}, here’s your signature`} sub={`${brandName} made it for you. Check your details, then add it to your email. It takes about 2 minutes.`} />
      {mine.installedAt && (
        <Note tone="green" className="mb-5" title="You’ve already added it">
          If you change something here or the design is new, copy it into your email again.
        </Note>
      )}
      <form
        className={COLUMNS}
        onSubmit={(e) => {
          e.preventDefault();
          if (d.fullName.trim() && !long) void next();
        }}
      >
        <div className="min-w-0 space-y-4">
          <PictureField
            title="Photo"
            hint={d.photoUrl ? 'Square works best.' : 'Optional. A photo helps people know who’s writing.'}
            kind="photo"
            url={d.photoUrl}
            upload={async (file) => upload.mutateAsync({ key, picture: await toUpload(file) })}
            onChange={(picture) => put({ photoUrl: picture?.url ?? '' })}
          />
          <Text label="Full name" maxLength={80} value={d.fullName} autoComplete="name" onChange={(e) => put({ fullName: e.target.value })} error={d.fullName.trim() ? undefined : 'Add your name. It’s the first line.'} />
          <Text
            label="Job title"
            maxLength={80}
            value={d.jobTitle}
            autoComplete="organization-title"
            onChange={(e) => put({ jobTitle: e.target.value })}
            error={long ? `Keep it under ${JOB_TITLE_MAX} characters.` : undefined}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Text label="Phone" type="tel" maxLength={40} value={d.phone} onChange={(e) => put({ phone: e.target.value })} />
            <Text label="Mobile" type="tel" maxLength={40} value={d.mobile} onChange={(e) => put({ mobile: e.target.value })} />
          </div>
          <Text label="LinkedIn (optional)" inputMode="url" value={d.linkedin} placeholder="linkedin.com/in/your-name" onChange={(e) => put({ linkedin: e.target.value })} />
          <p className="text-[12.5px] leading-[18px] text-[#6c7272]">Everything here is printed in your emails. Leave out what you don’t want to share.</p>
          <Btn type="submit" look="app" className="h-11 w-full sm:w-auto sm:px-8" disabled={save.isPending || !d.fullName.trim() || long}>
            {save.isPending ? 'Saving…' : 'Looks right, next'}
          </Btn>
        </div>
        {preview}
      </form>
    </>
  );
}
