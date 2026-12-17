/** One department: the people in it, and (at …/design) what their signatures look like. */
import { useMemo, useState } from 'react';
import { Link, Redirect } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MoveRight, Palette, Plus, Users } from '@shared/components/icons';
import { toast } from 'sonner';
import { brandContent } from '@server/modules/signatures/content';
import { plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { PageHead } from '@shared/components/prodesk/page';
import { Empty, Grey } from '@shared/components/prodesk/states';
import { Btn, buttonClass } from '@shared/components/prodesk/ui';
import { AddPeopleModal } from '../parts/add-people';
import { EmailFrame } from '../parts/preview';
import { MoveModal, PeopleTable, usePeopleActions } from '../parts/people-table';
import { BackTo, GenerateLink } from '../parts/pieces';
import { SmallError } from '../parts/states';
import type { StudioTarget } from '../parts/studio';
import { useSigkitt, type Department } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { departmentSample } from './departments';
import { Studio } from './studio';
import { NudgeNote } from './team';

export function DepartmentPage({ id, design, section }: { id: string; design?: boolean; section?: string }) {
  const department = useSigkitt().departments.find((d) => d.id === id);
  if (!department) return <Redirect to="/departments" replace />;
  return design ? <DesignPage department={department} section={section} /> : <PeoplePage department={department} />;
}

function PeoplePage({ department: d }: { department: Department }) {
  const trpc = useTRPC();
  const { brand, departments, price, free } = useSigkitt();
  const everyone = useQuery(trpc.sigkitt.people.list.queryOptions({ brandId: brand.id }));
  const [open, setOpen] = useState<'add' | 'move' | null>(null);
  const here = everyone.data?.filter((p) => p.departmentId === d.id) ?? [];
  const elsewhere = everyone.data?.filter((p) => p.departmentId !== d.id) ?? [];
  return (
    <>
      <BackTo href="/departments">All departments</BackTo>
      <PageHead title={d.name} sub={`Everyone here gets the ${d.name} design with their own details.`}>
        <Link href={`/departments/${d.id}/design`} className={buttonClass('outline')}>
          <Palette className="h-4 w-4" aria-hidden /> Edit design
        </Link>
        {elsewhere.length > 0 && (
          <Btn look="outline" onClick={() => setOpen('move')}>
            <MoveRight className="h-4 w-4" aria-hidden /> Move people here
          </Btn>
        )}
        {here.length > 0 && (
          <Btn look="app" onClick={() => setOpen('add')}>
            <Plus className="h-4 w-4" aria-hidden /> Add people
          </Btn>
        )}
      </PageHead>
      {!everyone.data ? (
        everyone.isError ? (
          <SmallError what="this department" onRetry={() => void everyone.refetch()} />
        ) : (
          <Grey className="h-[320px]" />
        )
      ) : here.length === 0 ? (
        <Empty
          icon={<Users />}
          title={`Nobody in ${d.name} yet`}
          actions={
            <>
              <Btn look="app" onClick={() => setOpen('add')}>
                Add people
              </Btn>
              {elsewhere.length > 0 && (
                <Btn look="outline" onClick={() => setOpen('move')}>
                  Move people here
                </Btn>
              )}
            </>
          }
          note={price && !free ? `${price} a month for each person. Moving is free.` : undefined}
        >
          Add people and they get the {d.name} signature with install steps.
        </Empty>
      ) : (
        <>
          <NudgeNote people={here} />
          <PeopleTable people={here} />
        </>
      )}
      <section className="mt-6 rounded-[14px] bg-[var(--app-pale)] p-4">
        <p className="mb-3 text-[12.5px] font-medium">{d.sample && d.people ? `How ${d.sample.fullName.split(' ')[0]}’s emails look` : `What the ${d.name} design looks like`}</p>
        <EmailFrame data={departmentSample(d)} className="max-w-[720px]" />
      </section>
      {open === 'add' && <AddPeopleModal departmentId={departments.length > 1 ? d.id : undefined} onClose={() => setOpen(null)} />}
      {open === 'move' && <MoveModal people={elsewhere} into={d.id} onClose={() => setOpen(null)} />}
    </>
  );
}

function DesignPage({ department: d, section }: { department: Department; section?: string }) {
  const trpc = useTRPC();
  const { brand, looks } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const { sendSteps } = usePeopleActions();
  const people = useQuery(trpc.sigkitt.people.list.queryOptions({ brandId: brand.id }));
  const save = useMutation(trpc.sigkitt.departments.saveDesign.mutationOptions());
  const undo = useMutation(
    trpc.sigkitt.departments.undoDesign.mutationOptions({
      onSuccess: async () => {
        await afterTeamChange();
        toast.success(`${d.name} is back to its earlier design`);
      },
      onError: (e) => toastError(e),
    }),
  );
  // As it's stored: while the company's disclaimer is switched off it mustn't get lost here.
  const raw = looks.departments.find((l) => l.id === d.id)!.look;
  const path = `/departments/${d.id}/design`;
  const target = useMemo<StudioTarget>(
    () => ({
      kind: 'department',
      id: d.id,
      name: d.name,
      path,
      department: d,
      base: brandContent(raw),
      saved: raw.design ?? {},
      save: async (_own, all) => {
        const { copyAgain } = await save.mutateAsync({ brandId: brand.id, departmentId: d.id, content: all });
        await afterTeamChange();
        if (!copyAgain.length) return;
        const again = people.data?.filter((p) => copyAgain.includes(p.id)) ?? [];
        toast(`${plural(copyAgain.length, 'person needs', 'people need')} to copy the new design into their email.`, {
          id: `copy-again-${d.id}`,
          duration: 15_000,
          ...(again.length && { action: { label: 'Email the steps', onClick: () => void sendSteps(again) } }),
        });
      },
      sample: departmentPerson(d),
    }),
    // The functions do the same thing every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d, raw, brand.id, people.data],
  );
  return (
    <Studio
      target={target}
      section={section}
      back={{ href: `/departments/${d.id}`, label: d.name }}
      head={
        <PageHead title={`${d.name} design`} sub={d.people ? `What ${plural(d.people, 'person', 'people')} in ${d.name} wear. Their own name, title and photo stay.` : 'Everyone you add here starts from this.'}>
          {d.canUndo && (
            <Btn look="outline" disabled={undo.isPending} onClick={() => undo.mutate({ brandId: brand.id, departmentId: d.id })}>
              Undo the last change
            </Btn>
          )}
          <GenerateLink href={`/generate?for=${d.id}`} />
        </PageHead>
      }
      next={null}
    />
  );
}

/** Whose details the preview shows while designing. */
function departmentPerson(d: Department) {
  const { fullName, jobTitle, email, phone, photoUrl, showPhoto } = departmentSample(d);
  return { fullName, jobTitle, email, phone, photoUrl, ...(photoUrl ? {} : { showPhoto }) };
}
