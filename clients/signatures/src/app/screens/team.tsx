/** Everyone with a signature, whichever department they're in. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, SearchX, Users } from '@shared/components/icons';
import { isEmail } from '@server/modules/signatures/checks';
import { plural } from '@shared/lib/desk-format';
import { useTRPC } from '@shared/lib/trpc';
import { Note, PageHead, Pick, SearchBox } from '@shared/components/prodesk/page';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { Btn } from '@shared/components/prodesk/ui';
import { AddPeopleModal } from '../parts/add-people';
import { PeopleTable, usePeopleActions } from '../parts/people-table';
import { SmallError } from '../parts/states';
import { useSigkitt, type Person } from '../sigkitt';

type Show = 'all' | 'todo' | 'done';

export const isDone = (p: Person) => p.status === 'installed';

export function TeamPage() {
  const trpc = useTRPC();
  const { brand, departments, price, free } = useSigkitt();
  const people = useQuery(trpc.sigkitt.people.list.queryOptions({ brandId: brand.id }));
  const [text, setText] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [adding, setAdding] = useState<{ start?: string } | null>(null);

  if (!people.data) return people.isError ? <SmallError what="your team" onRetry={() => void people.refetch()} /> : <SmallLoading />;
  const words = text.trim().toLowerCase();
  const shown = people.data.filter((p) => {
    const department = departments.find((d) => d.id === p.departmentId)?.name;
    const found = !words || [p.fullName, p.email, p.jobTitle, department].some((v) => v?.toLowerCase().includes(words));
    return found && (show === 'all' || isDone(p) === (show === 'done'));
  });
  const done = people.data.filter(isDone).length;
  return (
    <>
      <PageHead title="Team" sub={people.data.length ? `${plural(people.data.length, 'person', 'people')} · ${done} installed` : 'Everyone with a signature.'}>
        {people.data.length > 0 && (
          <Btn look="app" onClick={() => setAdding({})}>
            <Plus className="h-4 w-4" aria-hidden /> Add people
          </Btn>
        )}
      </PageHead>
      {people.data.length === 0 ? (
        <Empty
          icon={<Users />}
          title="It’s just you for now"
          actions={
            <Btn look="app" onClick={() => setAdding({})}>
              Add people
            </Btn>
          }
          note={price && !free ? `${price} a month for each person.` : undefined}
        >
          Add people to give them their own signature.
        </Empty>
      ) : (
        <>
          <WaitingNote people={people.data} />
          <NudgeNote people={people.data} />
          <div className="mb-4 flex flex-wrap gap-2">
            <SearchBox label="Search by name, email or department" value={text} onChange={setText} />
            <Pick
              label="Which people"
              value={show}
              onChange={setShow}
              options={[
                { id: 'all', name: 'All' },
                { id: 'todo', name: `To do ${people.data.length - done}` },
                { id: 'done', name: `Installed ${done}` },
              ]}
            />
          </div>
          {shown.length ? (
            <PeopleTable people={shown} showDepartment={departments.length > 1} />
          ) : (
            <Empty
              icon={<SearchX />}
              title={words ? `No one called “${text.trim()}”` : 'Nobody here'}
              actions={
                <>
                  <Btn
                    look="outline"
                    onClick={() => {
                      setText('');
                      setShow('all');
                    }}
                  >
                    Show everyone
                  </Btn>
                  {isEmail(text) && (
                    <Btn look="app" onClick={() => setAdding({ start: text.trim() })}>
                      Add {text.trim()}
                    </Btn>
                  )}
                </>
              }
            >
              {words ? 'Search by name, email or department.' : show === 'todo' ? 'Everyone has installed their signature.' : 'Nobody has installed their signature yet.'}
            </Empty>
          )}
        </>
      )}
      {adding && <AddPeopleModal start={adding.start} onClose={() => setAdding(null)} />}
    </>
  );
}

/** People who have a signature but haven't put it in their email. */
export function NudgeNote({ people }: { people: Person[] }) {
  const { sendSteps, sending } = usePeopleActions();
  const left = people.filter((p) => p.status === 'not-installed' || p.status === 'invited');
  const old = people.filter((p) => p.status === 'old-design');
  if (!left.length && !old.length) return null;
  return (
    <Note
      tone="amber"
      className="mb-4"
      title={[left.length && `${plural(left.length, 'person hasn’t', 'people haven’t')} installed yet`, old.length && `${plural(old.length, 'person has', 'people have')} the old design`]
        .filter(Boolean)
        .join(' · ')}
      action={
        <Btn look="outline" disabled={sending} onClick={() => void sendSteps([...left, ...old])}>
          {sending ? 'Sending…' : 'Send the steps'}
        </Btn>
      }
    >
      Send them their signature and how to add it to their email.
    </Note>
  );
}

/** Added before there was a card. */
function WaitingNote({ people }: { people: Person[] }) {
  const { isAdmin, overview } = useSigkitt();
  const waiting = people.filter((p) => p.status === 'waiting').length;
  if (!waiting) return null;
  return (
    <Note tone="blue" className="mb-4" title={`${plural(waiting, 'person is', 'people are')} waiting for a card`}>
      {isAdmin ? 'Add a card in Billing and their signatures go out straight away.' : `Ask ${overview.ownerFirstName ?? 'the owner'} to add a card in Billing.`}
    </Note>
  );
}
