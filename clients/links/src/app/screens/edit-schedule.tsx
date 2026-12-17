import { useState } from 'react';
import { useLocation } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import { useAddey } from '../addey';
import type { CampaignDetail } from '../format';
import { useLinksInvalidate } from '../use-invalidate';
import { codeName, codePath } from '../parts/go-live';
import { Note, PageHead } from '@shared/components/prodesk/page';
import { changesBetween, scheduleIssue, scheduleOf, toSave } from '../parts/schedule';
import { ScheduleEditor } from '../parts/schedule-editor';
import { CampaignChip, SchedulePreview } from '../parts/schedule-view';
import { Showing, WithCampaign } from './campaign-detail';

export const EditSchedulePage = ({ id }: { id: string }) => <WithCampaign id={id}>{(campaign) => <Editing campaign={campaign} />}</WithCampaign>;

function Editing({ campaign }: { campaign: CampaignDetail }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { timeZone } = useAddey();
  const { afterCampaignChange } = useLinksInvalidate();
  const [, navigate] = useLocation();
  // As it was on opening, so a refresh in the background doesn't undo anyone's work.
  const [before] = useState(() => scheduleOf(campaign, timeZone));
  const [schedule, setSchedule] = useState(before);
  const changes = changesBetween(before, schedule, timeZone);
  const issue = scheduleIssue(schedule);
  const done = () => navigate(codePath(campaign), { replace: true });

  const save = useMutation({
    ...trpc.linkCampaigns.saveSchedule.mutationOptions(),
    onSuccess: () => {
      toast.success(campaign.isActive ? 'Schedule saved. The live code follows it now.' : 'Schedule saved');
      afterCampaignChange();
      done();
    },
    onError: (e) => toastError(e),
  });

  const cancel = async () => {
    const sure =
      changes.length === 0 ||
      (await confirm({
        title: 'Leave without saving?',
        description: 'Your changes to this schedule will be lost.',
        confirmLabel: 'Leave',
        cancelLabel: 'Keep editing',
        destructive: true,
      }));
    if (sure) done();
  };
  const buttons = (
    <>
      <Btn look="outline" className="max-md:h-11" onClick={() => void cancel()}>
        Cancel
      </Btn>
      <Btn
        look="app"
        className="max-md:h-11"
        disabled={save.isPending || !!issue || changes.length === 0}
        onClick={() => save.mutate({ id: campaign.id, ...toSave(schedule, timeZone) })}
      >
        {save.isPending ? 'Saving…' : 'Save changes'}
      </Btn>
    </>
  );

  return (
    <>
      <PageHead title="Edit schedule" chip={<CampaignChip campaign={campaign} />} sub={codeName(campaign)}>
        <div className="flex gap-2 max-md:hidden">{buttons}</div>
      </PageHead>
      {campaign.isActive && (
        <Note tone="green" className="mb-5">
          <Showing campaign={campaign} />. Saved changes update the live code straight away, and the printed QR stays the same.
        </Note>
      )}
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <ScheduleEditor value={schedule} onChange={setSchedule} live={campaign.isActive} />
        <div className="space-y-4 md:sticky md:top-5">
          <SchedulePreview slug={campaign.slug} qrConfig={campaign.qrConfig} schedule={schedule} />
          <section aria-label="Your changes" className={cn(CARD, 'p-4')}>
            <h2 className="text-[13.5px] font-semibold">Your changes</h2>
            {changes.length ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12.5px] leading-[18px] marker:text-[#2fbdf5]">
                {changes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[12.5px] text-[#6c7272]">Nothing changed yet.</p>
            )}
            {campaign.clickCount > 0 && (
              <p className="mt-3 border-t border-[#eceeee] pt-2.5 text-[12px] leading-[17px] text-[#6c7272]">Clicks so far stay with the window they came from.</p>
            )}
          </section>
          {issue && changes.length > 0 && <Note tone="amber">{issue}</Note>}
          <div className="grid gap-2 md:hidden">{buttons}</div>
        </div>
      </div>
    </>
  );
}
