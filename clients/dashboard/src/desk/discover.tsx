import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Check } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS, type ProdeskAppId } from '@shared/components/prodesk/app-tile';
import type { DeskApp } from '@server/modules/desk/apps';
import { WordmarkTile } from '../suite/icons';
import { COMING_SOON, EARLIER_TOOLS, OPEN_APPS } from './apps';
import { Btn, CARD, Chip } from '@shared/components/prodesk/ui';
import { appState, type DeskHome } from './use-desk';

export function Discover({
  home,
  email,
  onOpenApp,
  onAbout,
  onOpenTool,
}: {
  home: DeskHome;
  /** Where "Notify me" sends the news. */
  email: string;
  onOpenApp: (app: DeskApp) => void;
  onAbout: (app: DeskApp) => void;
  onOpenTool: (id: string) => void;
}) {
  return (
    <div className="mx-auto w-full max-w-[1000px] px-4 pb-8 pt-5 md:px-6 md:py-9">
      <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.02em] md:text-[28px]">Apps for every part of your business</h1>
      <p className="mt-1.5 text-[13.5px] text-[#6c7272]">One login, one bill, one Strategist. We’re opening them one at a time.</p>

      <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {OPEN_APPS.map((id) => {
          const state = appState(home, id);
          return (
            <AppCard key={id} id={id} chip={<Chip tone={state === 'added' ? 'green' : 'blue'}>{state === 'added' ? 'Yours' : 'Ready to add'}</Chip>}>
              {state === 'added' && (
                <Btn onClick={() => onOpenApp(id)}>
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </Btn>
              )}
              {state === 'no-access' && <p className="text-[12px] text-[#6c7272]">Ask the brand’s owner for access.</p>}
              {state !== 'no-access' && (
                <Btn look={state === 'added' ? 'ghost' : 'primary'} onClick={() => onAbout(id)}>
                  Full details
                </Btn>
              )}
            </AppCard>
          );
        })}
        {COMING_SOON.map((id) => (
          <AppCard key={id} id={id} chip={<Chip>Coming soon</Chip>}>
            <NotifyMe app={id} email={email} />
          </AppCard>
        ))}
      </ul>

      <section className="mt-10">
        <h2 className="text-[16px] font-semibold">Tools you already have</h2>
        <p className="mt-1 text-[13px] text-[#6c7272]">From before the new ProDesk. They keep working while the new apps open.</p>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {EARLIER_TOOLS.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onOpenTool(t.id)}
                className={cn(
                  CARD,
                  'flex w-full items-center gap-3 p-3 text-left outline-none transition-colors hover:border-[#c3c8c9] focus-visible:ring-2 focus-visible:ring-[#121414]',
                )}
              >
                <span className="flex w-9 shrink-0">
                  <WordmarkTile app={t} size={36} radius={8} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{t.name}</span>
                  <span className="block truncate text-[11.5px] text-[#6c7272]">{t.tag}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function AppCard({ id, chip, children }: { id: ProdeskAppId; chip: React.ReactNode; children: React.ReactNode }) {
  const app = PRODESK_APPS[id];
  return (
    <li className={cn(CARD, 'flex flex-col p-5')}>
      <div className="flex items-start justify-between">
        <AppTile app={id} className="h-10 w-10" />
        {chip}
      </div>
      <h2 className="mt-3.5 text-[15px] font-semibold">{app.name}</h2>
      <p className="text-[12px] text-[#6c7272]">{app.kind}</p>
      <p className="mb-4 mt-2 text-[13px] leading-[18px] text-[#4b4f4f]">{app.blurb}</p>
      <div className="mt-auto flex items-center gap-2">{children}</div>
    </li>
  );
}

function NotifyMe({ app, email }: { app: ProdeskAppId; email: string }) {
  const trpc = useTRPC();
  const [done, setDone] = useState(false);
  const join = useMutation({
    ...trpc.marketing.joinList.mutationOptions(),
    onSuccess: () => setDone(true),
    onError: (e) => toastError(e),
  });
  if (done) {
    return (
      <p className="flex min-h-9 items-center gap-1.5 text-[12.5px] text-[#117a46]" role="status">
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> We’ll email you when it opens
      </p>
    );
  }
  return (
    <Btn
      look="outline"
      disabled={join.isPending}
      onClick={() => join.mutate({ email, list: 'apps', app: app as Exclude<ProdeskAppId, 'addey' | 'sigkitt'> })}
    >
      Notify me
    </Btn>
  );
}
