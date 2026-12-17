/** Every signature anyone on the team has saved, to look at or make a department from. */
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Building2, PenLine, Signature } from '@shared/components/icons';
import { ago } from '@shared/lib/desk-format';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { TEMPLATES } from '@shared/signatures';
import { PageHead } from '@shared/components/prodesk/page';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { CARD, Chip, buttonClass } from '@shared/components/prodesk/ui';
import { Thumb, drawnData } from '../parts/drawn';
import { BackTo } from '../parts/pieces';
import { SmallError } from '../parts/states';
import { useSigkitt } from '../sigkitt';

export function SavedPage() {
  const trpc = useTRPC();
  const { brand, mine, timeZone } = useSigkitt();
  const versions = useQuery(trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id, everyone: true }));
  if (!versions.data) return versions.isError ? <SmallError what="saved signatures" onRetry={() => void versions.refetch()} /> : <SmallLoading />;
  return (
    <>
      <BackTo href="/settings">Settings</BackTo>
      <PageHead title="Saved signatures" sub={`Everything people in ${brand.name} have saved. Use one for a department, or open your own.`} />
      {versions.data.length === 0 ? (
        <Empty
          icon={<Signature />}
          title="No saved designs"
          actions={
            <Link href="/new" className={buttonClass('app')}>
              Make one
            </Link>
          }
        >
          Save a design to use it again for another department, or to bring it back later.
        </Empty>
      ) : (
        <ul className={cn(CARD, 'divide-y divide-[#f0f2f2]')}>
          {versions.data.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3.5">
              <Thumb data={drawnData({ ...mine.design, ...v.content })} width={440} className="h-[64px] w-[128px] shrink-0 rounded-[6px] border border-[#eceeee] bg-white" />
              <div className="min-w-[160px] flex-1">
                <p className="flex items-center gap-2 text-[13.5px] font-medium leading-5">
                  <span className="truncate">{v.name}</span>
                  {v.isLive && <Chip tone="green">Live</Chip>}
                </p>
                <p className="text-[12px] leading-4 text-[#6c7272]">
                  {[v.mine ? 'You' : (v.by ?? 'A teammate'), TEMPLATES.find((t) => t.id === v.content.template)?.name, ago(v.updatedAt, timeZone)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="flex gap-2">
                <Link href={`/departments?from=${v.id}`} className={buttonClass('outline')}>
                  <Building2 className="h-4 w-4" aria-hidden /> Use for a department
                </Link>
                {v.mine && (
                  <Link href={`/signatures/${v.id}`} className={buttonClass('outline')}>
                    <PenLine className="h-4 w-4" aria-hidden /> Open
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
