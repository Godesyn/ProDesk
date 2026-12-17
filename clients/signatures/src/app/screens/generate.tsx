/** "Generate with AI": a sentence in, three designs out. Nothing changes until one is applied. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { Check, CircleCheck, LoaderCircle, Sparkles } from '@shared/components/icons';
import { toast } from 'sonner';
import type { RouterOutputs } from '@server/trpc/router';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { getErrorMessage, toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { LINK, LongText, Note, PageHead, Select } from '@shared/components/prodesk/page';
import { Grey } from '@shared/components/prodesk/states';
import { Btn, CARD, Chip, EYEBROW, Modal, Orb, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { Thumb, drawnData } from '../parts/drawn';
import { myDetails } from '../parts/my-details';
import { BackTo } from '../parts/pieces';
import { EmailFrame } from '../parts/preview';
import { useSigkitt, type Department } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

type Answer = RouterOutputs['sigkitt']['strategist']['options'];
type Option = Extract<Answer, { kind: 'options' }>['options'][number];

const BRIEF_MAX = 280;
const IDEAS = ['A hiring post for everyone', 'Simple, no photo', 'Gift cards for Christmas', 'Match our new logo'];
const CHANGES = ['More festive', 'Simpler', 'No photo', 'Smaller', 'Add a button'];
const LETTERS = ['A', 'B', 'C'];

/** The people a design would be for, with their details on it. */
const inDesign = (department: Department, own: ReturnType<typeof myDetails>, manages: boolean) => {
  const { sample } = department;
  const person =
    manages && sample
      ? { fullName: sample.fullName, jobTitle: sample.jobTitle ?? '', email: sample.email ?? '', phone: sample.phone ?? '', photoUrl: sample.photoUrl ?? '', showPhoto: !!sample.photoUrl }
      : own;
  return (option: Option) =>
    drawnData({ ...department.design, ...person, ...option.design, ...(!person.photoUrl && { showPhoto: false }) }, department.campaign);
};

export function GeneratePage() {
  const trpc = useTRPC();
  const sigkitt = useSigkitt();
  const { brand, departments, mine, manages, overview } = sigkitt;
  const [params] = useSearchParams();
  const [brief, setBrief] = useState('');
  const [departmentId, setDepartmentId] = useState(params.get('for') ?? mine.id);
  const [withCampaign, setWithCampaign] = useState(true);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [chosen, setChosen] = useState(0);
  const [question, setQuestion] = useState<{ text: string; answers: string[] } | null>(null);
  const [asking, setAsking] = useState<'refine' | 'apply' | null>(null);
  const [applied, setApplied] = useState<{ option: Option; people: number; copyAgain: string[] } | null>(null);

  const department = departments.find((d) => d.id === departmentId) ?? mine;
  const own = useMemo(() => myDetails(sigkitt), [sigkitt]);
  const draw = useMemo(() => inDesign(department, own, manages), [department, own, manages]);

  const generate = useMutation(
    trpc.sigkitt.strategist.options.mutationOptions({
      onSuccess: (answer) => {
        if (answer.kind === 'question') {
          setOptions(null);
          setQuestion({ text: answer.question, answers: answer.answers });
        } else {
          setQuestion(null);
          setOptions(answer.options);
          setChosen(0);
        }
      },
    }),
  );
  const ask = (text: string) => {
    const words = text.trim().slice(0, BRIEF_MAX);
    setBrief(words);
    if (words.length < 4) return setQuestion({ text: 'Who is it for, and is it for an occasion?', answers: IDEAS.slice(0, 3) });
    setQuestion(null);
    generate.mutate({ brandId: brand.id, departmentId: department.id, brief: words, withCampaign });
  };

  if (applied) return <Applied {...applied} department={department} draw={draw} onAgain={() => setApplied(null)} />;

  const who = department.isDefault && departments.length === 1 ? 'everyone' : department.name;
  const mayApply = manages && overview.settings.strategistCanChange;
  const option = options?.[chosen];
  return (
    <>
      <BackTo href="/" />
      <PageHead title="Generate with AI" sub="Describe it, and the Strategist designs 3 on-brand options from your brand kit." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <form
          className="h-fit space-y-5 rounded-[14px] bg-[#f5f6f6] p-4 md:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            ask(brief);
          }}
        >
          <div className="flex gap-3">
            <Orb tone="sigkitt" className="h-8 w-8" />
            <p className="flex-1 text-[13.5px] leading-5 text-[#4b4f4f]">
              Describe the signature you want. I’ll design 3 options using your colours, logo, people and live campaigns.
            </p>
          </div>
          <LongText
            label="Your idea"
            rows={4}
            maxLength={BRIEF_MAX}
            value={brief}
            placeholder="Who it’s for, the occasion, any link"
            error={question && !generate.isPending ? (brief.trim().length < 4 ? 'Too short to design from' : undefined) : undefined}
            hint={
              <span className="flex justify-end tabular-nums">
                {brief.length}/{BRIEF_MAX}
              </span>
            }
            onChange={(e) => setBrief(e.target.value)}
          />
          <div>
            <p className={cn(EYEBROW, 'mb-2')}>Try</p>
            <Chips words={IDEAS} onPick={setBrief} />
          </div>
          <div>
            <p className={cn(EYEBROW, 'mb-1')}>The Strategist will use</p>
            <ul className="divide-y divide-[#e6e8e8] text-[13px]">
              <li className="flex min-h-11 items-center justify-between gap-3">
                Your {brand.name} colours and logo
                {manages && (
                  <Link href={`/departments/${department.id}/design/colours`} className={cn(LINK, 'text-[12.5px]')}>
                    Edit
                  </Link>
                )}
              </li>
              <li className="py-2.5">
                {manages && departments.length > 1 ? (
                  <Select
                    label="Who it’s for"
                    value={department.id}
                    onChange={setDepartmentId}
                    options={departments.map((d) => ({ id: d.id, name: `${d.name} · ${plural(d.people, 'person', 'people')}` }))}
                  />
                ) : (
                  (manages ? plural(department.people, 'person', 'people') : 'Your own details')
                )}
              </li>
              <li className="flex min-h-11 items-center justify-between gap-3">
                <span className="min-w-0 truncate">{department.campaign ? `The ${department.campaign.name} banner` : 'Campaign banners'}</span>
                <Switch label="Use campaign banners" on={withCampaign} onChange={setWithCampaign} />
              </li>
            </ul>
          </div>
          <Btn type="submit" look="app" className="h-11 w-full" disabled={generate.isPending}>
            <Sparkles className="h-4 w-4" aria-hidden /> {generate.isPending ? 'Designing…' : options ? 'Generate again' : 'Generate options'}
          </Btn>
          <p className="text-center text-[12px] text-[#6c7272]">Nothing changes until you apply one.</p>
        </form>

        <section aria-live="polite" className="min-w-0 rounded-[14px] bg-[var(--app-pale)] p-4 md:p-5">
          {generate.isPending ? (
            <Designing department={department} who={who} withCampaign={withCampaign} manages={manages} />
          ) : generate.isError ? (
            <Middle title="Couldn’t design options">
              <p>{getErrorMessage(generate.error).replace(/^Couldn’t design options\W*/, '') || 'Try again in a moment.'}</p>
              <Btn look="app" className="mt-4" onClick={() => ask(brief)}>
                Try again
              </Btn>
            </Middle>
          ) : question ? (
            <Middle title="I need a bit more to get this right">
              <p>{question.text}</p>
              <div className="mt-4 flex justify-center">
                <Chips words={question.answers} onPick={(answer) => ask(brief.trim().length < 4 ? answer : `${brief.trim()} (${answer})`)} />
              </div>
            </Middle>
          ) : options && option ? (
            <>
              <ul role="radiogroup" aria-label="Options" className="space-y-3">
                {options.map((o, i) => (
                  <li key={`${i}${o.title}`}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={i === chosen}
                      onClick={() => setChosen(i)}
                      className={cn(
                        'block w-full rounded-[12px] border bg-white p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#121414]',
                        i === chosen ? 'border-[var(--app)] shadow-[0_0_0_1px_var(--app)]' : 'border-[#e2e4e5]',
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={cn('grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border', i === chosen ? 'border-[var(--app)] bg-[var(--app)]' : 'border-[#c3c8c9]')}>
                          {i === chosen && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                          Option {LETTERS[i]} · {o.title}
                        </span>
                        {i === 0 && <Chip tone="green">Best match</Chip>}
                      </span>
                      <span className="mt-3 block">
                        <Thumb data={draw(o)} width={600} className="h-[190px] rounded-[8px] bg-white" />
                      </span>
                      <span className="mt-2 block text-[12.5px] leading-[18px] text-[#5b6060]">{o.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="sticky bottom-0 -mx-4 mt-4 flex flex-wrap gap-2 bg-[var(--app-pale)] px-4 py-3 md:-mx-5 md:px-5">
                {mayApply && (
                  <Btn look="app" className="max-md:h-11 max-md:w-full" onClick={() => setAsking('apply')}>
                    Apply {LETTERS[chosen]} to {who}
                  </Btn>
                )}
                <OnlyForMe option={option} main={!mayApply} />
                <Btn look="outline" className="max-md:h-11 max-md:flex-1" onClick={() => setAsking('refine')}>
                  Refine
                </Btn>
              </div>
              <p className="flex items-center gap-1.5 text-[12.5px] text-[#117a46]">
                <Check className="h-4 w-4" aria-hidden /> Each option uses your own colours and works in Outlook.
              </p>
              {manages && !mayApply && (
                <p className="mt-2 text-[12.5px] text-[#6c7272]">
                  The Strategist can only suggest here.{' '}
                  <Link href="/settings" className={LINK}>
                    An admin can change that in Settings.
                  </Link>
                </p>
              )}
            </>
          ) : (
            <Middle title="Your options show up here">
              <p>Tell the Strategist who it’s for and what’s on. It takes about ten seconds.</p>
            </Middle>
          )}
        </section>
      </div>
      {asking === 'refine' && option && (
        <RefineModal
          letter={LETTERS[chosen]!}
          option={option}
          asked={{ brandId: brand.id, departmentId: department.id, brief, withCampaign }}
          onClose={() => setAsking(null)}
          onDone={(next) => {
            setOptions((now) => now!.map((o, i) => (i === chosen ? next : o)));
            setAsking(null);
          }}
        />
      )}
      {asking === 'apply' && option && (
        <ApplyModal
          letter={LETTERS[chosen]!}
          option={option}
          department={department}
          who={who}
          onClose={() => setAsking(null)}
          onDone={(result) => {
            setAsking(null);
            setApplied({ option, ...result });
          }}
        />
      )}
    </>
  );
}

const Middle = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="mx-auto flex min-h-[320px] max-w-[380px] flex-col items-center justify-center text-center text-[13.5px] leading-5 text-[#5b6060]">
    <Orb tone="sigkitt" className="h-14 w-14" />
    <h2 className="mb-1.5 mt-4 text-[17px] font-semibold text-[#121414]">{title}</h2>
    {children}
  </div>
);

const Chips = ({ words, onPick }: { words: readonly string[]; onPick: (word: string) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {words.map((word) => (
      <button
        key={word}
        type="button"
        onClick={() => onPick(word)}
        className="min-h-9 rounded-full border border-[#dccdf1] bg-white px-3 text-[12.5px] font-medium text-[var(--app-text)] outline-none hover:bg-[var(--app-pale)] focus-visible:ring-2 focus-visible:ring-[#121414] md:min-h-8"
      >
        {word}
      </button>
    ))}
  </div>
);

/** What it's working from while the answer is on its way. */
function Designing({ department, who, withCampaign, manages }: { department: Department; who: string; withCampaign: boolean; manages: boolean }) {
  const steps = [
    'Reading your brand kit',
    manages ? `Looking at ${plural(department.people, 'person', 'people')} in ${who}` : 'Looking at your details',
    ...(withCampaign && department.campaign ? [`Adding the ${department.campaign.name} banner`] : []),
    'Drawing 3 options',
  ];
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setAt((n) => Math.min(n + 1, steps.length - 1)), 1800);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div>
      <div className="flex items-center gap-3">
        <Orb tone="sigkitt" className="h-10 w-10 animate-pulse" />
        <div>
          <h2 className="text-[16px] font-semibold">Designing 3 options…</h2>
          <p className="text-[12.5px] text-[#5b6060]">About 10 seconds</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-[13px]">
        {steps.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-2', i > at && 'text-[#8a8f8f]')}>
            {i < at ? <Check className="h-4 w-4 text-[#117a46]" aria-hidden /> : <LoaderCircle className={cn('h-4 w-4', i === at ? 'animate-spin' : 'opacity-30')} aria-hidden />}
            {s}
          </li>
        ))}
      </ul>
      <div className="mt-5 space-y-3">
        {[0, 1, 2].map((i) => (
          <Grey key={i} className="h-[120px] bg-white" />
        ))}
      </div>
    </div>
  );
}

/** Keeps the design as a signature of their own; the department doesn't change. */
function OnlyForMe({ option, main }: { option: Option; main: boolean }) {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const sigkitt = useSigkitt();
  const { afterVersionChange } = useSigkittInvalidate();
  const save = useMutation(
    trpc.sigkitt.versions.save.mutationOptions({
      onSuccess: async ({ id }) => {
        await afterVersionChange();
        navigate(`/signatures/${id}`);
      },
      onError: (e) => toastError(e),
    }),
  );
  return (
    <Btn
      look={main ? 'app' : 'outline'}
      className={main ? 'max-md:h-11 max-md:w-full' : 'max-md:h-11 max-md:flex-1'}
      disabled={save.isPending}
      onClick={() => {
        const own = myDetails(sigkitt);
        save.mutate({
          brandId: sigkitt.brand.id,
          name: option.title,
          content: { ...own, ...option.design, ...(!own.photoUrl && { showPhoto: false }) },
        });
      }}
    >
      {save.isPending ? 'Saving…' : 'Only for me'}
    </Btn>
  );
}

function RefineModal({ letter, option, asked, onClose, onDone }: {
  letter: string;
  option: Option;
  asked: { brandId: string; departmentId: string; brief: string; withCampaign: boolean };
  onClose: () => void;
  onDone: (option: Option) => void;
}) {
  const trpc = useTRPC();
  const [change, setChange] = useState('');
  const refine = useMutation(trpc.sigkitt.strategist.refine.mutationOptions({ onSuccess: onDone, onError: (e) => toastError(e) }));
  return (
    <Modal title={`Refine option ${letter}`} onClose={onClose} className="max-w-[440px]" focusFirst="textarea">
      <form
        className="p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (change.trim()) refine.mutate({ ...asked, option, change: change.trim() });
        }}
      >
        <p className="mb-3 text-[13px] leading-5 text-[#5b6060]">Tell me what to change. I’ll keep your brand colours and people.</p>
        <LongText label="What should change?" rows={3} maxLength={BRIEF_MAX} value={change} onChange={(e) => setChange(e.target.value)} className="mb-3" />
        <Chips words={CHANGES} onPick={(word) => setChange((now) => (now.trim() ? `${now.trim()}, ${word.toLowerCase()}` : word).slice(0, BRIEF_MAX))} />
        <div className="mt-5 flex justify-end gap-2">
          <Btn look="outline" disabled={refine.isPending} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" disabled={!change.trim() || refine.isPending}>
            {refine.isPending ? 'Changing it…' : `Update option ${letter}`}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

function ApplyModal({ letter, option, department, who, onClose, onDone }: {
  letter: string;
  option: Option;
  department: Department;
  who: string;
  onClose: () => void;
  onDone: (result: { people: number; copyAgain: string[] }) => void;
}) {
  const trpc = useTRPC();
  const { brand, timeZone } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const apply = useMutation(
    trpc.sigkitt.strategist.applyDesign.mutationOptions({
      onSuccess: async (result) => {
        await afterTeamChange();
        onDone(result);
      },
      onError: (e) => toastError(e),
    }),
  );
  const { people, installed, campaign } = department;
  return (
    <Modal title={`Apply to ${who}?`} onClose={onClose} className="max-w-[440px]">
      <div className="p-5">
        <p className="text-[13.5px] leading-5 text-[#4b4f4f]">
          Option {letter} replaces the signature design for {plural(people, 'person', 'people')}. Their own names, titles and photos stay.
        </p>
        {installed > 0 && (
          <Note tone="amber" className="mt-3">
            {plural(installed, 'person has', 'people have')} it in their email already. They need to copy it again, and you can email them the steps next.
          </Note>
        )}
        {campaign && option.design.campaignBanner !== false && (
          <Note tone="blue" className="mt-3">
            It shows the {campaign.name} banner{campaign.endsAt ? ` until ${dayMonth(campaign.endsAt, timeZone)}` : ''}. After that it goes away on its own.
          </Note>
        )}
        <p className="mt-3 text-[12.5px] text-[#6c7272]">This doesn’t change what you pay.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn look="outline" disabled={apply.isPending} onClick={onClose}>
            Cancel
          </Btn>
          <Btn look="app" disabled={apply.isPending} onClick={() => apply.mutate({ brandId: brand.id, departmentId: department.id, design: option.design })}>
            {apply.isPending ? 'Applying…' : people ? `Apply to ${plural(people, 'person', 'people')}` : 'Apply'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

const UNDO_SECONDS = 30;

function Applied({ option, people, copyAgain, department, draw, onAgain }: {
  option: Option;
  people: number;
  copyAgain: string[];
  department: Department;
  draw: (option: Option) => ReturnType<typeof drawnData>;
  onAgain: () => void;
}) {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const [left, setLeft] = useState(UNDO_SECONDS);
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const undo = useMutation(
    trpc.sigkitt.departments.undoDesign.mutationOptions({
      onSuccess: async () => {
        await afterTeamChange();
        toast.success(`${department.name} is back to its earlier design`);
        onAgain();
      },
      onError: (e) => toastError(e),
    }),
  );
  const send = useMutation(
    trpc.sigkitt.people.sendSteps.mutationOptions({
      onSuccess: async ({ sent }) => {
        await afterTeamChange();
        toast.success(`Steps sent to ${plural(sent, 'person', 'people')}`);
      },
      onError: (e) => toastError(e),
    }),
  );
  return (
    <>
      <PageHead title={`${department.name} · ${option.title}`} sub="Applied just now with the Strategist" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <section className={cn(CARD, 'h-fit p-5 md:p-6')}>
          <CircleCheck className="h-10 w-10 text-[#117a46]" strokeWidth={1.6} aria-hidden />
          <h2 className="mt-3 text-[18px] font-semibold leading-6">{department.name} has its new design</h2>
          <p className="mt-1.5 text-[13.5px] leading-5 text-[#4b4f4f]">
            {people ? `${plural(people, 'person gets', 'people get')} it with their own name, title and photo.` : 'Everyone you add here gets it with their own name, title and photo.'}
            {copyAgain.length > 0 && ` ${plural(copyAgain.length, 'person has', 'people have')} the old one in their email and need to copy it again.`}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {copyAgain.length > 0 && !send.isSuccess && (
              <Btn look="app" disabled={send.isPending} onClick={() => send.mutate({ brandId: brand.id, ids: copyAgain })}>
                {send.isPending ? 'Sending…' : `Email ${plural(copyAgain.length, 'person', 'people')} the steps`}
              </Btn>
            )}
            <Link href={`/departments/${department.id}`} className={buttonClass(copyAgain.length > 0 && !send.isSuccess ? 'outline' : 'app')}>
              See {department.name}
            </Link>
            {left > 0 && (
              <Btn look="ghost" disabled={undo.isPending} onClick={() => undo.mutate({ brandId: brand.id, departmentId: department.id })}>
                Undo · {left} s
              </Btn>
            )}
          </div>
        </section>
        <aside className="rounded-[14px] bg-[var(--app-pale)] p-4">
          <p className="mb-3 text-[12.5px] font-medium">{department.sample ? `How ${department.sample.fullName.split(' ')[0]}’s emails look now` : 'How emails look now'}</p>
          <EmailFrame data={draw(option)} />
        </aside>
      </div>
    </>
  );
}
