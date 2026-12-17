/** "Final checks": does everything in the signature work, before anyone gets it in an email? */
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight, CircleCheck, CircleX, LoaderCircle, TriangleAlert } from '@shared/components/icons';
import { PICTURE_MAX, contrastProblems, linksOf, problemsIn } from '@server/modules/signatures/checks';
import type { SignatureContent } from '@server/modules/signatures/content';
import { bareUrl, dayMonth, plural } from '@shared/lib/desk-format';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { LINK } from '@shared/components/prodesk/page';
import { CARD } from '@shared/components/prodesk/ui';
import type { Department } from '../sigkitt';
import { pictureWeight } from './pictures';
import { sectionOf, type SectionId } from './sections';

type Verdict = 'ok' | 'tip' | 'bad' | 'busy';

export interface Check {
  title: string;
  text: ReactNode;
  verdict: Verdict;
  /** The part of the signature to put it right in. */
  fix?: SectionId;
}

const pictures = (c: SignatureContent) =>
  (
    [
      ['Photo', c.showPhoto && c.photoUrl],
      ['Logo', c.showLogo && c.logoUrl],
      ['Logo on the bar', (c.template === 'imagecard' || c.template === 'brandedcard') && c.barLogoUrl],
      ['Second logo', c.poweredByLogoUrl],
      ['Banner', c.showBanner && c.bannerUrl],
    ] as const
  ).flatMap(([name, url]) => (url ? [{ name, url }] : []));

/** `key` changes when the signature does, so the checks run again. */
export function useChecks(brandId: string, key: string, content: SignatureContent, department: Department, timeZone: string): { checks: Check[]; busy: boolean } {
  const trpc = useTRPC();
  const askLinks = useMutation(trpc.sigkitt.checkLinks.mutationOptions());
  const askPictures = useMutation(trpc.sigkitt.checkPictures.mutationOptions());
  const links = linksOf(content);
  const images = pictures(content);
  const linkAnswers = useQuery({
    queryKey: ['sigkitt-check-links', brandId, key],
    queryFn: () => (links.length ? askLinks.mutateAsync({ brandId, urls: links.map((l) => l.url) }) : []),
    staleTime: 60_000,
    retry: false,
  });
  const pictureAnswers = useQuery({
    queryKey: ['sigkitt-check-pictures', brandId, key],
    queryFn: () => (images.length ? askPictures.mutateAsync({ brandId, urls: images.map((p) => p.url) }) : []),
    staleTime: 60_000,
    retry: false,
  });

  const [problem] = Object.entries(problemsIn(content)) as [keyof SignatureContent, string][];
  const reachable = !!(content.phone || content.mobile || content.website);
  const [hard] = contrastProblems(content);
  const { campaign } = department;

  const checks: Check[] = [
    problem || !reachable
      ? { title: 'Name, title and contact', text: problem?.[1] ?? 'Add a phone number or a website.', verdict: 'bad', fix: problem ? sectionOf(problem[0]).id : 'contact' }
      : { title: 'Name, title and contact', text: [content.fullName, content.jobTitle].filter(Boolean).join(', '), verdict: 'ok' },
    checkPictureAnswers(images, pictureAnswers.data, pictureAnswers.isError),
    checkLinkAnswers(links, linkAnswers.data, linkAnswers.isError),
    ...(hard
      ? [{ title: 'Easy to read', text: `${hard.what}: ${hard.ratio.toFixed(1)}:1 contrast. Aim for 4.5:1.`, verdict: 'tip', fix: 'colours' } satisfies Check]
      : [{ title: 'Easy to read', text: 'Colours stand out well enough.', verdict: 'ok' } satisfies Check]),
    ...(content.campaignBanner !== false && campaign
      ? [{ title: `${campaign.name} banner`, text: campaign.endsAt ? `Live until ${dayMonth(campaign.endsAt, timeZone)}` : 'Live', verdict: 'ok' } satisfies Check]
      : []),
  ];
  return { checks, busy: checks.some((c) => c.verdict === 'busy') };
}

function checkPictureAnswers(images: { name: string; url: string }[], answers: { url: string; bytes: number | null }[] | undefined, failed: boolean): Check {
  const title = 'Pictures';
  if (!images.length) return { title, text: 'None in this signature.', verdict: 'ok' };
  if (failed) return { title, text: 'We couldn’t check them just now.', verdict: 'tip' };
  if (!answers) return { title, text: 'Checking…', verdict: 'busy' };
  const seen = images.map((p) => ({ ...p, bytes: answers.find((a) => a.url === p.url)?.bytes ?? null }));
  const gone = seen.find((p) => p.bytes === null);
  const heavy = seen.find((p) => p.bytes! > PICTURE_MAX);
  const fix = (p: { name: string }): SectionId => (p.name === 'Banner' ? 'banner' : 'pictures');
  if (gone) return { title, text: `${gone.name} doesn’t open. Upload it again.`, verdict: 'bad', fix: fix(gone) };
  if (heavy) return { title, text: `${heavy.name} is ${pictureWeight(heavy.bytes!)}. Email apps may leave out pictures over 200 KB.`, verdict: 'tip', fix: fix(heavy) };
  return { title, text: `${seen.map((p) => `${p.name} ${pictureWeight(p.bytes!)}`).join(' · ')} · under 200 KB`, verdict: 'ok' };
}

function checkLinkAnswers(links: ReturnType<typeof linksOf>, answers: { url: string; state: string; reason?: string }[] | undefined, failed: boolean): Check {
  const title = 'Links';
  if (!links.length) return { title, text: 'None in this signature.', verdict: 'ok' };
  if (failed) return { title, text: 'We couldn’t check them just now.', verdict: 'tip' };
  if (!answers) return { title, text: 'Checking…', verdict: 'busy' };
  const broken = links.filter((l) => answers.find((a) => a.url === l.url)?.state === 'broken');
  if (!broken.length) return { title, text: links.length === 1 ? 'It opens.' : `All ${links.length} open.`, verdict: 'ok' };
  return {
    title,
    text: `${broken.length} of ${links.length} ${broken.length === 1 ? 'doesn’t' : 'don’t'} open: ${broken.map((l) => `${l.name} (${bareUrl(l.url)})`).join(', ')}`,
    verdict: 'bad',
    fix: sectionOf(broken[0]!.field).id,
  };
}

const ICONS = {
  ok: <CircleCheck className="h-[18px] w-[18px] text-[#117a46]" aria-label="Good" />,
  tip: <TriangleAlert className="h-[18px] w-[18px] text-[#b45309]" aria-label="Worth a look" />,
  bad: <CircleX className="h-[18px] w-[18px] text-[#d92d20]" aria-label="Needs a fix" />,
  busy: <LoaderCircle className="h-[18px] w-[18px] animate-spin text-[#8a8f8f]" aria-label="Checking" />,
};

export function ChecksCard({ checks, path }: { checks: Check[]; path: string }) {
  const count = (verdict: Verdict) => checks.filter((c) => c.verdict === verdict).length;
  const summary = count('busy')
    ? 'We test your signature before you copy it.'
    : [`${plural(count('ok'), 'check')} passed`, count('tip') && plural(count('tip'), 'optional tip'), count('bad') && `${count('bad')} to fix`].filter(Boolean).join(', ');
  return (
    <section className={CARD} aria-label="Final checks">
      <div className="border-b border-[#eceeee] px-4 py-3">
        <h2 className="text-[14px] font-semibold">Final checks</h2>
        <p role="status" className="text-[12.5px] leading-[18px] text-[#6c7272]">
          {summary}
        </p>
      </div>
      <ul className="divide-y divide-[#eceeee]">
        {checks.map((c) => (
          <li key={c.title} className="flex items-start gap-3 px-4 py-2.5">
            <span className="mt-px shrink-0">{ICONS[c.verdict]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium leading-5">{c.title}</p>
              <p className={cn('break-words text-[12px] leading-[17px]', c.verdict === 'bad' ? 'text-[#b42318]' : 'text-[#6c7272]')}>{c.text}</p>
            </div>
            {c.fix && (
              <Link href={`${path}/${c.fix}`} className={cn(LINK, 'flex min-h-9 shrink-0 items-center text-[12.5px]')}>
                Fix <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
