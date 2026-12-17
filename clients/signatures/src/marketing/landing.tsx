/** SigKitt's public page, for visitors who aren't signed in. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowDown, ArrowRight, Check, Play, Star } from '@shared/components/icons';
import { TEMPLATES } from '@shared/signatures';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { JoinListForm } from '@shared/components/prodesk/site/join-list';
import {
  AppName,
  AppNav,
  Fit,
  FooterColumns,
  LEGAL,
  PromoPanel,
  Questions,
  SITE_BUTTON,
  SITE_COLUMN,
  SiteItem,
  prodeskSite,
  promoSeconds,
  useSitePrices,
  usePublicPage,
  type Promo,
  type SiteLink,
} from '@shared/components/prodesk/site/parts';
import { PRODESK_ORIGINS, originUrl } from '@shared/lib/origins';
import { cn, formatPrice } from '@shared/lib/utils';
import { Drawn } from '../app/parts/drawn';
import { Builder } from './builder';
import {
  BannerSchedule,
  HeroPicture,
  MailWindow,
  NumbersPicture,
  PALE_VIOLET,
  SPARKLE,
  SpringBanner,
  StrategistChat,
  TeamsPicture,
  VIOLET,
  harbour,
} from './pictures';

const NAV: SiteLink[] = [
  { label: 'Try it', href: '#try' },
  { label: 'AI', href: '#ai' },
  { label: 'Teams', href: '#teams' },
  { label: 'Campaigns', href: '#campaigns' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

/** A button in SigKitt's violet, added to SITE_BUTTON. */
const VIOLET_BUTTON = 'bg-[var(--app)] text-white shadow-[0_10px_24px_-10px_rgba(137,82,205,.8)] hover:bg-[var(--app-dark)]';
const PALE = 'bg-[#f7f5fd]';

type Price = { amount: number; currency: string } | null | undefined;

/** The heading of a section: a small line above, and the end of the title in violet. */
function Heading({
  eyebrow,
  title,
  violet,
  sub,
  dark,
  center,
}: {
  eyebrow?: string;
  title: string;
  violet: string;
  sub?: string;
  dark?: boolean;
  center?: boolean;
}) {
  return (
    <div className={cn(center && 'text-center')}>
      {eyebrow && <p className={cn('mb-3 text-[13.5px] font-semibold', dark ? PALE_VIOLET : 'text-[#5b34b0]')}>{eyebrow}</p>}
      <h2 className="text-balance text-[32px] font-semibold leading-[36px] tracking-[-0.045em] md:text-[54px] md:leading-[58px]">
        {title} <span className={dark ? PALE_VIOLET : VIOLET}>{violet}</span>
      </h2>
      {sub && (
        <p
          className={cn(
            'mt-4 max-w-[680px] text-[16px] leading-6 md:text-[18px] md:leading-[26px]',
            dark ? 'text-white/65' : 'text-[#5e6262]',
            center && 'mx-auto text-balance',
          )}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

/* ── Promo ───────────────────────────────────────────────────────────────── */

/** One scene of the promo, drawn at 520 × 320 and shrunk to the panel it's in. */
const Picture = ({ children }: { children: ReactNode }) => (
  <div className="flex w-full max-w-[260px] justify-center sm:max-w-[400px] lg:max-w-[520px]">
    <Fit width={520} height={320}>
      <div className="flex h-full items-center justify-center gap-4 text-[#121414]">{children}</div>
    </Fit>
  </div>
);

const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('rounded-[14px] bg-white p-5 shadow-[0_20px_50px_-20px_rgba(0,0,0,.6)]', className)}>{children}</div>
);

const PROMO: Promo = {
  scenes: [
    {
      caption: 'Build it in a minute.',
      picture: (
        <Picture>
          <Card>
            <Drawn data={harbour('classic', '#8855cf')} />
          </Card>
        </Picture>
      ),
    },
    {
      caption: 'Copy it into Gmail, Outlook or Apple Mail.',
      picture: (
        <Picture>
          {['Gmail', 'Outlook', 'Apple Mail'].map((app) => (
            <Card key={app} className="flex w-[150px] flex-col items-center gap-3 text-[15px] font-semibold">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-[#ecfdf3] text-[#067647]">
                <Check className="h-5 w-5" strokeWidth={2.6} />
              </span>
              {app}
            </Card>
          ))}
        </Picture>
      ),
    },
    {
      caption: 'Put a banner under every email.',
      picture: (
        <Picture>
          <Card className="w-[470px]">
            <Drawn data={harbour('minimal', '#8855cf')} />
            <SpringBanner className="mt-4" />
          </Card>
        </Picture>
      ),
    },
    {
      caption: 'See every click.',
      picture: (
        <Picture>
          <Card className="w-[300px]">
            <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-[#6c7272]">Clicks this month</p>
            <p className="mt-1 text-[52px] font-semibold leading-[56px] tracking-[-0.03em]">1,906</p>
            <p className="mt-1 text-[14px] font-medium text-[#067647]">▲ 18% on last month</p>
          </Card>
        </Picture>
      ),
    },
  ],
};

/* ── Questions ───────────────────────────────────────────────────────────── */

const questions = (each: string | null) => [
  {
    q: 'Can AI make my signatures?',
    a: 'Yes. Tell the Strategist what you want, like “Christmas signatures for front of house”, and it designs three on-brand options from your brand kit. Pick one and apply it to the whole department in a click.',
  },
  {
    q: 'Can I manage SigKitt just by chatting?',
    a: 'The Strategist sits inside ProDesk, next to SigKitt. Ask it for new designs or how your team is doing. It always asks you before anything that costs money.',
  },
  {
    q: 'Which email apps does it work with?',
    a: 'Gmail, Outlook (web, the new app and Windows) and Apple Mail, on computers and phones. For any other app you can copy the HTML.',
  },
  {
    q: 'Do people have to reinstall when banners change?',
    a: 'No. Banners start, change and stop by themselves in every email. A new design is different: people copy it again, and SigKitt emails them the steps.',
  },
  {
    q: 'How does billing work?',
    a: `${each ? `${each} per person per month` : 'A small price per person per month'}, for everyone you add. Designing, previewing and saving is free, and you only add a card when you add people. Campaigns, departments, analytics and AI are included.`,
  },
  {
    q: 'Will it look right in dark mode?',
    a: 'Yes. You see it in light and dark before you install, and on Auto it follows the reader’s email app.',
  },
  {
    q: 'Can I use my own brand colours and fonts?',
    a: 'Yes. Your logo, colours and font come from your ProDesk brand kit, or type in your own. Email apps don’t load custom fonts, so SigKitt shows you the fallback before you install.',
  },
];

/* ── The page ────────────────────────────────────────────────────────────── */

export function SigkittLanding() {
  usePublicPage('SigKitt — email signatures for your whole team');
  const [playing, setPlaying] = useState(false);
  const promo = useRef<HTMLDivElement>(null);
  const price = useSitePrices()?.sigkittPerson;
  const each = price ? formatPrice(price.amount, price.currency) : null;

  const watch = () => {
    setPlaying(true);
    promo.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#121414] antialiased">
      <AppNav app="sigkitt" links={NAV} />
      <main>
        <Hero each={each} onWatch={watch} />

        <div ref={promo} className={cn(SITE_COLUMN, 'py-14 md:py-[88px]')}>
          <PromoPanel
            app="sigkitt"
            sub="Build a signature, give it to your team, and see every click."
            promo={PROMO}
            glow="#4a2a7a"
            playing={playing}
            onPlaying={setPlaying}
          />
        </div>

        <section id="try" className={cn(PALE, 'py-16 md:py-[110px]')}>
          <div className={SITE_COLUMN}>
            <Heading
              title="Build your signature"
              violet="right here."
              sub="Type, pick a template and a colour. What you see is what lands in your recipient’s inbox."
            />
            <div className="mt-8 md:mt-12">
              <Builder />
            </div>
          </div>
        </section>

        <section id="ai" className="bg-[radial-gradient(120%_90%_at_10%_0%,#6b3fb0_0%,#3f2275_45%,#1d1236_100%)] py-16 text-white md:py-[110px]">
          <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,490px)] lg:gap-16')}>
            <div>
              <Heading eyebrow="ProDesk Strategist · AI" title="Don’t build it." violet="Just ask." dark />
              <p className="mt-5 max-w-[490px] text-[16px] leading-[26px] text-white/80 md:text-[17px]">
                Describe what you want in one sentence. The Strategist designs on-brand signatures from your brand kit and gives them to a whole
                department in one click, all inside ProDesk.
              </p>
              <ul className="mt-7 space-y-4">
                {[
                  ['Generate in a click', 'Three on-brand options from one sentence, using your colours, logo and people.'],
                  ['Roll out to a team', 'Apply it to a department. Everyone gets their new signature & the steps.'],
                  ['Manage by chat', 'Ask about installs, banners and clicks without opening a screen.'],
                ].map(([title, body]) => (
                  <li key={title} className="flex gap-3">
                    {SPARKLE}
                    <span>
                      <span className="block text-[16px] font-semibold">{title}</span>
                      <span className="mt-0.5 block text-[14px] leading-5 text-white/65">{body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <StrategistChat />
          </div>
        </section>

        <section id="teams" className="bg-[#0a0a0a] py-16 text-white md:py-[110px]">
          <div className={SITE_COLUMN}>
            <Heading
              eyebrow="Teams & departments"
              title="One brand."
              violet="Every department."
              sub="Give each team its own design, then send everyone their install steps. See who’s done at a glance."
              dark
              center
            />
            <div className="mt-10 md:mt-14">
              <TeamsPicture />
            </div>
          </div>
        </section>

        <section id="campaigns" className="py-16 md:py-[110px]">
          <div className={SITE_COLUMN}>
            <Heading
              eyebrow="Campaign banners"
              title="Every email is"
              violet="a free billboard."
              sub="Schedule banners under every signature in the company. They switch on time, and nobody has to reinstall anything."
            />
            <div className="mt-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-8">
              <BannerSchedule />
              <MailWindow title="Any email, any person">
                <Drawn data={harbour('classic', '#8855cf')} />
                <SpringBanner className="mt-4" />
              </MailWindow>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
              {[
                ['Rotate or randomise', 'Several banners in one campaign. Show them in order or mix them up.'],
                ['Pick departments', 'Christmas bookings for front of house only, hiring for everyone.'],
                ['Track every click', 'Each banner gets its own link and its own numbers.'],
              ].map(([title, body]) => (
                <article key={title} className="rounded-[16px] border border-[#e6e3ee] p-5">
                  <h3 className="text-[16px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-[14px] leading-5 text-[#5e6262]">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="analytics" className={cn(PALE, 'py-16 md:py-[110px]')}>
          <div className={SITE_COLUMN}>
            <Heading eyebrow="Analytics" title="See what" violet="your emails earn." sub="Clicks on every link, banner and social icon, by person, department and day." />
            <div className="mt-8 md:mt-10">
              <NumbersPicture />
            </div>
          </div>
        </section>

        <BetterTogether />
        <Pricing price={price} each={each} />
        <InsideProdesk />

        <section id="faq" className="py-16 md:py-[100px]">
          <div className="mx-auto w-full max-w-[800px] px-5">
            <h2 className="mb-8 text-[36px] font-semibold tracking-[-0.045em] md:text-[54px]">Questions</h2>
            <Questions items={questions(each)} />
          </div>
        </section>

        <section className="bg-[linear-gradient(180deg,#0a0a0a_0%,#1a1240_100%)] py-16 text-center text-white md:py-[100px]">
          <div className={SITE_COLUMN}>
            <h2 className="text-[34px] font-semibold leading-[38px] tracking-[-0.045em] md:text-[54px] md:leading-[58px]">
              Make every email <span className={PALE_VIOLET}>count.</span>
            </h2>
            <p className="mt-3 text-[16px] text-white/70 md:text-[17px]">
              Free to design. {each ? `${each} per person` : 'Pay per person'} when your team is on.
            </p>
            <Link href="/signup" className={cn(SITE_BUTTON, 'mt-7 bg-white px-7 text-[#121414] hover:opacity-90')}>
              Start free
            </Link>
          </div>
        </section>
      </main>
      <Footer currency={price?.currency} />
    </div>
  );
}

function Hero({ each, onWatch }: { each: string | null; onWatch: () => void }) {
  return (
    <div className="border-t border-[#efedf3] bg-[radial-gradient(90%_120%_at_100%_30%,#efe8fc_0%,#f8f6fd_45%,#fff_80%)]">
      <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-10 py-12 md:py-[80px] lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-10')}>
        <div>
          <a
            href={prodeskSite()}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-[#e6e3ee] bg-white/70 px-3 text-[11.5px] text-[#4b4f4f] transition-colors hover:bg-white sm:px-3.5 sm:text-[13px]"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--app)]" /> Part of ProDesk · one login for every business tool
            <ArrowRight className="h-3.5 w-3.5 shrink-0 max-sm:hidden" aria-hidden />
          </a>
          <h1 className="mt-6 text-[44px] font-semibold leading-[46px] tracking-[-0.05em] md:mt-8 md:text-[80px] md:leading-[80px]">
            Every email.
            <br />
            <span className={VIOLET}>On brand.</span>
          </h1>
          <p className="mt-6 max-w-[470px] text-[17px] leading-[26px] text-[#5e6262] md:text-[18px] md:leading-[28px]">
            Email signatures for your whole team. Built in a minute, installed in Gmail, Outlook & Apple Mail, and turned into a free billboard with
            campaign banners.
          </p>
          <div className="mt-7 flex gap-2.5 md:gap-3">
            <Link href="/signup" className={cn(SITE_BUTTON, VIOLET_BUTTON, 'whitespace-nowrap max-sm:flex-1 max-sm:px-2')}>
              Start free — no card
            </Link>
            <a href="#try" className={cn(SITE_BUTTON, 'whitespace-nowrap border border-[#121414] bg-white px-6 hover:bg-[#f5f6f6] max-sm:flex-1 max-sm:px-2')}>
              Build yours <ArrowDown className="h-4 w-4" aria-hidden />
            </a>
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] text-[#4b4f4f] sm:text-[13.5px] md:mt-6">
            {[`${TEMPLATES.length} templates`, each ? `${each} per person / month` : 'Pay per person', 'Gmail · Outlook · Apple', 'AI built in'].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#7443c4]" strokeWidth={2.6} aria-hidden /> {t}
              </li>
            ))}
          </ul>
          <button type="button" onClick={onWatch} className="mt-6 flex min-h-9 items-center gap-2 text-[14px] font-semibold text-[#4b4f4f] hover:text-[#121414]">
            <span className="grid h-8 w-8 place-items-center rounded-full border border-[#d9d4e4] bg-white">
              <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" aria-hidden />
            </span>
            Watch it in {promoSeconds(PROMO)} seconds
          </button>
        </div>
        <Fit width={600} height={630} className="mx-auto">
          <HeroPicture />
        </Fit>
      </div>
    </div>
  );
}

function BetterTogether() {
  return (
    <section className="py-16 md:py-[110px]">
      <div className={SITE_COLUMN}>
        <Heading eyebrow="Better together" title="Signatures that" violet="work with your other apps." />
        <div className="mt-8 grid grid-cols-1 gap-4 md:mt-10 md:grid-cols-2 md:gap-5">
          <article className="flex flex-col rounded-[20px] bg-[linear-gradient(120deg,#0b0b0c,#2b2a33)] p-6 text-white md:p-7">
            <AppTile app="addey" className="h-9 w-9" />
            <h3 className="mt-5 text-[22px] font-semibold tracking-[-0.02em] md:text-[26px]">Use your Addey links</h3>
            <p className="mt-2 max-w-[440px] text-[14.5px] leading-[22px] text-white/70">
              Put an Addey short link on any button or social. Change where it goes any time, even in emails already sent.
            </p>
            <a
              href={originUrl(PRODESK_ORIGINS.links, '/')}
              className="mt-8 flex h-11 w-fit items-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-4 text-[14px] font-semibold transition-colors hover:bg-white/20"
            >
              See Addey <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
          </article>
          <article className="rounded-[20px] border border-[#e6e3ee] p-6 md:p-7">
            <span className="inline-flex h-7 items-center rounded-full bg-[#fef0c7] px-3 text-[12.5px] font-semibold text-[#93370d]">Coming soon</span>
            <h3 className="mt-4 text-[22px] font-semibold tracking-[-0.02em] md:text-[26px]">Reviews from {PRODESK_APPS.verdict.name}</h3>
            <p className="mt-2 max-w-[440px] text-[14.5px] leading-[22px] text-[#5e6262]">
              Show your latest star rating under your name, kept up to date from {PRODESK_APPS.verdict.name}.
            </p>
            <p className="mt-4 flex items-center gap-1 text-[13.5px] text-[#5e6262]" role="img" aria-label="Example: 4.9 stars from 312 reviews">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="h-5 w-5 fill-[#f5b301] text-[#f5b301]" aria-hidden />
              ))}
              <span className="ml-1.5">4.9 · 312 reviews</span>
            </p>
            <div className="mt-6 max-w-[400px]">
              <JoinListForm list="apps" app="verdict" button="Notify me" thanks="Thanks. We’ll email you when it’s ready." tone="light" />
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

const PLAN = ['Departments & install steps for everyone', 'Unlimited campaign banners', 'Analytics on every click'];

function Pricing({ price, each }: { price: Price; each: string | null }) {
  const [people, setPeople] = useState(12);
  const total = price ? formatPrice(price.amount * people, price.currency) : null;
  return (
    <section id="pricing" className={cn(PALE, 'py-16 md:py-[110px]')}>
      <div className={SITE_COLUMN}>
        <Heading
          title={each ? `${each} a person.` : 'Pay per person.'}
          violet="That’s it."
          sub="Everything included for everyone. Add or remove people any time, and you only pay for seats in use."
        />
        <div className="mt-8 grid grid-cols-1 gap-4 md:mt-10 md:grid-cols-2 md:gap-5">
          <div className="self-start rounded-[20px] border border-[#e6e3ee] bg-white p-6 md:p-7">
            <label htmlFor="site-people" className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#6c7272]">
              How many people?
            </label>
            <p className="mt-2 flex items-baseline gap-3">
              <span className="text-[56px] font-semibold leading-none tracking-[-0.04em]">{people}</span>
              <span className="text-[16px] text-[#5e6262]">{people === 1 ? 'person' : 'people'}</span>
            </p>
            <input
              id="site-people"
              type="range"
              min={1}
              max={200}
              value={people}
              onChange={(e) => setPeople(Number(e.target.value))}
              className="site-slider mt-6 h-6 w-full rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#7443c4] focus-visible:ring-offset-4"
              style={{ '--filled': `${((people - 1) / 199) * 100}%` } as CSSProperties}
            />
            <p className="mt-1 flex justify-between text-[12.5px] text-[#6c7272]">
              <span>1</span>
              <span>200</span>
            </p>
            <p className="mt-5 text-[14px] text-[#5e6262]">
              Over 200 people?{' '}
              <Link href="/support" className="font-semibold text-[#5b34b0] hover:underline">
                Talk to us
              </Link>
            </p>
          </div>
          <div className="rounded-[20px] bg-[linear-gradient(110deg,#0b0a10_0%,#1b1340_60%,#24145a_100%)] p-6 text-white md:p-7">
            <p className="text-[11.5px] font-medium uppercase tracking-[0.1em] text-[#a98be6]">Your plan</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-[52px] font-semibold leading-none tracking-[-0.04em]">{total ?? 'Free to design'}</span>
              {total && <span className="text-[15px] text-white/65">/ month</span>}
            </p>
            <ul className="mt-6 space-y-2 text-[14.5px]">
              {[`All ${TEMPLATES.length} templates & brand kit`, ...PLAN].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#a98be6]" aria-hidden /> {item}
                </li>
              ))}
              <li className="flex gap-2.5 text-[#c4a6f2]">
                <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> AI Strategist: designs signatures & rolls them out for you
              </li>
            </ul>
            <Link href="/signup" className={cn(SITE_BUTTON, 'mt-7 h-11 bg-white px-5 text-[15px] text-[#121414] hover:opacity-90')}>
              Start free — design first
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

const FAMILY = [
  { app: 'sigkitt', kind: 'Email signatures' },
  { app: 'addey', kind: 'Links & QR codes' },
] as const;

function InsideProdesk() {
  return (
    <section className="py-10 md:py-[90px]">
      <div className={SITE_COLUMN}>
        <div className="grid grid-cols-1 items-center gap-8 rounded-[24px] bg-[linear-gradient(110deg,#0a0a0b,#26252c)] p-6 text-white md:p-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,410px)]">
          <div>
            <h2 className="text-[28px] font-semibold leading-[32px] tracking-[-0.04em] md:text-[38px] md:leading-[42px]">
              One login for every tool your business needs.
            </h2>
            <p className="mt-3 max-w-[520px] text-[15px] leading-6 text-white/70">
              SigKitt opens inside ProDesk, next to your other apps. One bill, one brand kit, and one AI Strategist you can ask from anywhere.
            </p>
            <a
              href={prodeskSite()}
              className="mt-6 flex h-11 w-fit items-center gap-2 rounded-[8px] border border-white/20 bg-white/10 px-4 text-[14px] font-semibold transition-colors hover:bg-white/20"
            >
              Explore ProDesk <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {FAMILY.map(({ app, kind }) => (
              <div key={app} className="flex items-center gap-3 rounded-[12px] border border-white/15 bg-white/[.06] p-3">
                <AppTile app={app} className="h-8 w-8" />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{PRODESK_APPS[app].name}</span>
                  <span className="block truncate text-[12px] text-white/60">{kind}</span>
                </span>
              </div>
            ))}
            {[
              [PRODESK_APPS.verdict.name, 'Reviews · soon'],
              ['More apps', 'On the way'],
            ].map(([name, kind]) => (
              <div key={name} className="flex items-center gap-3 rounded-[12px] border border-white/15 bg-white/[.06] p-3">
                <span className="h-8 w-8 shrink-0 rounded-[8px] border border-dashed border-white/30" />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{name}</span>
                  <span className="block truncate text-[12px] text-white/60">{kind}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Footer ──────────────────────────────────────────────────────────────── */

const FOOTER: { title: string; links: SiteLink[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Builder', href: '#try' },
      { label: 'Departments', href: '#teams' },
      { label: 'Campaigns', href: '#campaigns' },
      { label: 'Analytics', href: '#analytics' },
      { label: 'Pricing', href: '#pricing' },
    ],
  },
  { title: 'Install', links: [{ label: 'Gmail' }, { label: 'Outlook' }, { label: 'Apple Mail' }, { label: 'On your phone' }] },
  {
    title: 'Company',
    links: [{ label: 'About ProDesk', href: prodeskSite() }, { label: 'Careers' }, { label: 'Blog' }, { label: 'Support', href: '/support' }],
  },
  { title: 'Legal', links: [LEGAL[1]!, LEGAL[0]!, { label: 'Security' }, LEGAL[2]!] },
];

const SOCIAL_MARKS = [
  { label: 'LinkedIn', mark: 'in' },
  { label: 'Instagram', mark: 'ig' },
  { label: 'X', mark: 'X' },
  { label: 'YouTube', mark: '▶' },
];

function Footer({ currency }: { currency?: string }) {
  return (
    <footer className="bg-[#050505] text-white">
      <div className={cn(SITE_COLUMN, 'pb-8 pt-12 md:pt-[64px]')}>
        <div className="grid grid-cols-1 gap-9 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12">
          <div>
            <AppName app="sigkitt" />
            <p className="mt-4 max-w-[260px] text-[14px] leading-5 text-white/70">Email signatures for teams that care how they look. By ProDesk.</p>
            <ul className="mt-4 flex gap-2">
              {SOCIAL_MARKS.map((s) => (
                <li key={s.label} title={s.label} aria-label={s.label} className="grid h-9 w-9 place-items-center rounded-[8px] bg-white/10 text-[12.5px] font-semibold">
                  <span aria-hidden>{s.mark}</span>
                </li>
              ))}
            </ul>
          </div>
          <FooterColumns columns={FOOTER} />
        </div>
        <div className="mt-10 flex flex-col gap-4 border-t border-white/10 pt-6 text-[13.5px] md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-semibold">ProDesk family</span>
            <span className="flex items-center gap-1.5 text-white/80">
              <AppTile app="sigkitt" className="h-5 w-5" /> SigKitt
            </span>
            <a href={originUrl(PRODESK_ORIGINS.links, '/')} className="flex min-h-9 items-center gap-1.5 text-white/80 transition-colors hover:text-white">
              <AppTile app="addey" className="h-5 w-5" /> Addey
            </a>
            <span className="text-white/50">{PRODESK_APPS.verdict.name} · soon</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 text-white/60">
            <span>© {new Date().getFullYear()} ProDesk</span>
            <SiteItem link={{ label: 'prodesk.com', href: prodeskSite() }} className="flex min-h-9 items-center" />
            <span>English{currency && ` · ${currency}`}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
