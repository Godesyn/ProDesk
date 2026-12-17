/** Everyone's signature on one page, for a team that would rather share one link than invite people. */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from '@shared/components/icons';
import type { RouterOutputs } from '@server/trpc/router';
import { personContent } from '@server/modules/signatures/content';
import { plural } from '@shared/lib/desk-format';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { PageHead, SearchBox } from '@shared/components/prodesk/page';
import { Empty } from '@shared/components/prodesk/states';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import { Thumb, drawnData } from '../app/parts/drawn';
import { Installer } from '../app/parts/installer';
import { BackButton } from '../app/parts/pieces';
import { EmailFrame } from '../app/parts/preview';
import { lookFor } from '../app/sigkitt';
import { PublicFrame, PublicWait } from './frame';

type Page = RouterOutputs['signatures']['share']['getBrand'];
type Member = Page['people'][number];

/** Addresses from before brands had a name in theirs. */
export function TeamPageById({ id }: { id: string }) {
  const trpc = useTRPC();
  return <Shown page={useQuery({ ...trpc.signatures.share.getBrand.queryOptions({ signatureBrandId: id }), retry: false })} />;
}

export function TeamPageBySlug({ brand, department }: { brand: string; department?: string }) {
  const trpc = useTRPC();
  const everyone = useQuery({ ...trpc.signatures.share.getBrandBySlug.queryOptions({ slug: brand }), enabled: !department, retry: false });
  const one = useQuery({
    ...trpc.signatures.share.getDepartmentBySlug.queryOptions({ brandSlug: brand, departmentSlug: department ?? '' }),
    enabled: !!department,
    retry: false,
  });
  return <Shown page={department ? one : everyone} />;
}

function Shown({ page }: { page: { data?: Page; error: { message: string; data?: { code?: string } | null } | null; refetch: () => unknown } }) {
  if (!page.data) return <PublicWait error={page.error} onRetry={() => void page.refetch()} />;
  const { brandName, brandLogoUrl } = page.data;
  return (
    <PublicFrame title={`${brandName} email signatures`} brand={{ name: brandName, logoUrl: brandLogoUrl }}>
      <People page={page.data} />
    </PublicFrame>
  );
}

/** Someone's signature: with the campaign's banner as it looks today, and without for copying. */
function drawPerson(page: Page, person: Member) {
  const department = page.departments.find((d) => d.id === person.departmentId) ?? page.departments[0]!;
  const content = personContent(lookFor(department.look, page.disclaimerOn), person);
  return { shown: drawnData(content, department.campaign), plain: drawnData(content) };
}

function People({ page }: { page: Page }) {
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Member | null>(null);
  const words = text.trim().toLowerCase();
  const people = page.people.filter((p) => !words || [p.fullName, p.jobTitle, p.email].some((v) => v?.toLowerCase().includes(words)));

  if (chosen) {
    const { shown, plain } = drawPerson(page, chosen);
    return (
      <>
        <BackButton onClick={() => setChosen(null)} />
        <PageHead title={chosen.fullName} sub="Where do you write your emails? We copy the right format and show you the steps." />
        <Installer
          data={plain}
          ready={async () => ({ brandId: page.brandId, memberId: chosen.id, departmentId: chosen.departmentId })}
          // This page doesn't know who's looking, so it can't tick anyone off. The first click in their emails does.
          onInstalled={async () => setChosen(null)}
          aside={
            <div className="rounded-[14px] bg-[var(--app-pale)] p-4 lg:sticky lg:top-4">
              <p className="mb-3 text-[12.5px] font-medium">What people see</p>
              <EmailFrame data={shown} />
            </div>
          }
        />
      </>
    );
  }
  return (
    <>
      <PageHead
        title={page.departmentName ? `${page.departmentName} signatures` : 'Email signatures'}
        sub={page.people.length ? `Find your name, copy your signature and paste it into your email. ${plural(page.people.length, 'person', 'people')}.` : undefined}
      >
        {page.people.length > 6 && <SearchBox label="Search by name" value={text} onChange={setText} />}
      </PageHead>
      {page.people.length === 0 ? (
        <Empty icon={<Users />} title="Nobody here yet">
          When {page.brandName} adds people, their signatures show up on this page.
        </Empty>
      ) : people.length === 0 ? (
        <Empty
          icon={<Users />}
          title={`No one called “${text.trim()}”`}
          actions={
            <Btn look="outline" onClick={() => setText('')}>
              Show everyone
            </Btn>
          }
        >
          Ask whoever sent you this page to add you.
        </Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {people.map((p) => (
            <PersonCard key={p.id} page={page} person={p} onChoose={() => setChosen(p)} />
          ))}
        </ul>
      )}
    </>
  );
}

function PersonCard({ page, person, onChoose }: { page: Page; person: Member; onChoose: () => void }) {
  const { shown } = useMemo(() => drawPerson(page, person), [page, person]);
  return (
    <li className={cn(CARD, 'flex flex-col p-3')}>
      <Thumb data={shown} width={460} className="h-[140px] rounded-[8px] bg-[#fafafa]" />
      <p className="mt-3 truncate px-1 text-[14px] font-semibold leading-5">{person.fullName}</p>
      <p className="truncate px-1 text-[12.5px] leading-[18px] text-[#6c7272]">{person.jobTitle || person.email}</p>
      <Btn look="app" className="mt-3 max-md:h-11" aria-label={`Copy ${person.fullName}’s signature`} onClick={onChoose}>
        This is me
      </Btn>
    </li>
  );
}
