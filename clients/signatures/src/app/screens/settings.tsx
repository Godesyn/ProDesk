/** What goes for every signature of the brand. Admins change it, editors can look. */
import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight } from '@shared/components/icons';
import { toast } from 'sonner';
import type { RouterInputs } from '@server/trpc/router';
import { plural } from '@shared/lib/desk-format';
import { signOut, useCurrentUser } from '@shared/auth/auth-context';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { TEMPLATES } from '@shared/signatures';
import { LINK, PageHead, Section, SwitchRow } from '@shared/components/prodesk/page';
import { isOpenTicket } from '@shared/components/prodesk/support';
import { Btn, CARD, EYEBROW } from '@shared/components/prodesk/ui';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { useSupportTickets } from '@shared/pages/support/use-support';
import { RemoveSigkitt } from '../parts/remove-sigkitt';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

type Switches = Omit<RouterInputs['sigkitt']['saveSettings'], 'brandId'>;

export function SettingsPage() {
  const trpc = useTRPC();
  const { brand, overview, looks, departments, isAdmin, free } = useSigkitt();
  const { afterSettingsChange } = useSigkittInvalidate();
  const { data: user } = useCurrentUser();
  const versions = useQuery(trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id, everyone: true }));
  const open = useSupportTickets().data?.items.filter(isOpenTicket).length;
  const [removing, setRemoving] = useState(false);
  // Each switch moves at once and goes back if it didn't save.
  const [moving, setMoving] = useState<Switches>({});
  const save = useMutation(
    trpc.sigkitt.saveSettings.mutationOptions({
      onSuccess: async () => {
        await afterSettingsChange();
        toast.success('Saved');
      },
      onError: (e) => toastError(e),
      onSettled: () => setMoving({}),
    }),
  );
  const on = { ...overview.settings, ...moving };
  const set = (part: Switches) => {
    setMoving(part);
    save.mutate({ brandId: brand.id, ...part });
  };
  const main = departments[0]!;
  const { counts, money, isOwner } = overview;
  const wording = looks.departments[0]!.look.design?.disclaimer || looks.departments[0]!.look.disclaimer;
  return (
    <>
      <PageHead title="Settings" sub={isAdmin ? `SigKitt settings for ${brand.name}.` : `How ${brand.name} uses SigKitt. The owner and admins can change this.`} />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <div>
            <h2 className={cn(EYEBROW, 'mb-1.5 px-1')}>SigKitt</h2>
            <ul className={cn(CARD, 'divide-y divide-[#f0f2f2] overflow-hidden')}>
              <Go href="/settings/saved" name="Saved signatures" value={versions.data?.length} />
              <Go href="/team" name="Team and seats" value={counts && `${counts.installed} of ${counts.seats} installed`} />
              {money && <Go href="/billing" name="Billing" value={free ? 'Free' : `${formatPrice(money.monthly, money.currency)} a month`} />}
              <Go href="/support" name="Support" value={open ? `${open} open` : undefined} />
            </ul>
          </div>
          <div>
            <h2 className={cn(EYEBROW, 'mb-1.5 px-1')}>Defaults</h2>
            <div className={cn(CARD, 'divide-y divide-[#f0f2f2] overflow-hidden')}>
              <ul>
                <Go href={`/departments/${main.id}/design/template`} name={`Default template${departments.length > 1 ? ` · ${main.name}` : ''}`} value={TEMPLATES.find((t) => t.id === (main.design.template ?? 'classic'))!.name} />
              </ul>
              <fieldset disabled={!isAdmin || save.isPending} className="divide-y divide-[#f0f2f2] px-4">
                <SwitchRow
                  title="Email disclaimer"
                  note={
                    <>
                      {wording ? 'Company wording at the bottom of every signature.' : 'There’s no company wording yet.'}{' '}
                      <Link href={`/departments/${main.id}/design/action`} className={LINK}>
                        {wording ? 'Change the wording' : 'Write it'}
                      </Link>
                    </>
                  }
                  on={on.disclaimerOn}
                  onChange={(disclaimerOn) => set({ disclaimerOn })}
                />
                <SwitchRow
                  title="Install reminders"
                  note="Once a week we email people who haven’t put their signature in yet."
                  on={on.installReminders}
                  onChange={(installReminders) => set({ installReminders })}
                />
                <SwitchRow
                  title="Strategist can make changes"
                  note="Off, it only suggests designs. On, you can put one on a department with one button. It always asks before anything that costs money."
                  on={on.strategistCanChange}
                  onChange={(strategistCanChange) => set({ strategistCanChange })}
                />
              </fieldset>
            </div>
          </div>
          <div>
            <h2 className={cn(EYEBROW, 'mb-1.5 px-1')}>Emails to the owner and admins</h2>
            <fieldset disabled={!isAdmin || save.isPending} className={cn(CARD, 'divide-y divide-[#f0f2f2] px-4')}>
              <SwitchRow title="A campaign goes live" note="With the banner and where it shows." on={on.emailCampaignLive} onChange={(emailCampaignLive) => set({ emailCampaignLive })} />
              <SwitchRow
                title="Monthly summary"
                note="Clicks, the best links and who hasn’t installed. On the 1st."
                on={on.emailMonthlySummary}
                onChange={(emailMonthlySummary) => set({ emailMonthlySummary })}
              />
            </fieldset>
          </div>
        </div>
        <div className="space-y-4">
          <Section title="Your account" sub={user?.email}>
            <SignOut />
          </Section>
          {isOwner && (
            <section className="rounded-[12px] border border-[#f3c6c2] bg-[#fffafa] p-5">
              <p className={cn(EYEBROW, 'text-[#b42318]')}>Danger zone</p>
              <h2 className="mt-1.5 text-[14px] font-semibold leading-5">Remove SigKitt from {brand.name}</h2>
              <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#5b6060]">
                {counts?.seats ? `Banners stop in every email and ${plural(counts.seats, 'seat')} end today.` : 'Takes SigKitt off this brand.'} You can add it back later.
              </p>
              <Btn look="danger" className="mt-4" onClick={() => setRemoving(true)}>
                Remove SigKitt…
              </Btn>
            </section>
          )}
        </div>
      </div>
      {removing && <RemoveSigkitt onClose={() => setRemoving(false)} />}
    </>
  );
}

export function SignOut({ className }: { className?: string }) {
  const confirm = useConfirm();
  const ask = async () => {
    const sure = await confirm({ title: 'Sign out?', description: 'You’ll need to log in again to get back in.', confirmLabel: 'Sign out' });
    if (sure) void signOut();
  };
  return (
    <Btn look="outline" className={className} onClick={() => void ask()}>
      Sign out
    </Btn>
  );
}

function Go({ href, name, value }: { href: string; name: string; value?: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-12 items-center gap-3 px-4 py-2 text-[13.5px] outline-none hover:bg-[#fafbfb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
      >
        <span className="flex-1 font-medium">{name}</span>
        {value != null && <span className="text-[13px] text-[#6c7272]">{value}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-[#9aa0a0]" aria-hidden />
      </Link>
    </li>
  );
}
