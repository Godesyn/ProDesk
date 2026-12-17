/** Addey's public page, for visitors who aren't signed in. */
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import {
  ArrowRight,
  Calendar,
  ChartNoAxesColumn,
  Check,
  CirclePause,
  Clock,
  List,
  Pencil,
  Play,
  RotateCcw,
  Users,
  X,
  type LucideIcon,
} from '@shared/components/icons';
import { cn, formatPrice } from '@shared/lib/utils';
import { Backdrop } from '@shared/components/prodesk/site/backdrop';
import {
  AppNav,
  Fit,
  PromoPanel,
  Questions,
  SITE_BUTTON,
  SITE_COLUMN,
  prodeskSite,
  promoSeconds,
  useSitePrices,
  usePublicPage,
  type Promo,
  type SiteLink,
} from '@shared/components/prodesk/site/parts';
import { CampaignYear, NumbersCard, STYLED, Steps } from './demos';
import { BLUE, Heading, SideHeading } from './headings';
import { DemoQr, Destination, HeroPicture, Phone, PhonePage, Poster } from './pictures';
import { Playground } from './playground';
import { Audiences, Footer, InsideProdesk, Pricing, USES } from './sections';

const NAV: SiteLink[] = [
  { label: 'How it works', href: '#how' },
  { label: 'Try it', href: '#try' },
  { label: 'Campaigns', href: '#campaigns' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

/** One scene of the promo, drawn at 520 × 320 and shrunk to the panel it's in. */
const Picture = ({ children }: { children: ReactNode }) => (
  <div className="flex w-full max-w-[240px] justify-center sm:max-w-[400px] lg:max-w-[520px]">
    <Fit width={520} height={320}>
      <div className="flex h-full items-center justify-center gap-10 text-[#121414]">{children}</div>
    </Fit>
  </div>
);
const MenuPhone = ({ name, tint }: { name: string; tint: string }) => (
  <Phone className="h-[312px] w-[196px]">
    <PhonePage page={{ name, tint, url: 'harbourcafe.com.au/menu', button: 'Order now' }} short />
  </Phone>
);

const PROMO: Promo = {
  scenes: [
    { caption: 'Print one code.', picture: <Picture><Poster /></Picture> },
    { caption: 'People scan it.', picture: <Picture><MenuPhone name="Autumn menu" tint="#fbe3c9" /></Picture> },
    { caption: 'The menu changes? Change where it goes.', picture: <Picture><Destination className="scale-[1.4]" /></Picture> },
    {
      caption: 'Same printed code. New page.',
      picture: (
        <Picture>
          <Poster />
          <MenuPhone name="Winter menu" tint="#d3ecfa" />
        </Picture>
      ),
    },
  ],
};

const PROBLEMS = [
  { icon: X, title: '5,000 flyers, one typo', body: 'A wrong link means a full reprint. With Addey you just change where it points.' },
  { icon: Clock, title: 'Seasons and sales end', body: 'Point the same code at the next offer — or schedule it to switch on its own.' },
  { icon: RotateCcw, title: 'Dead links hurt trust', body: 'Codes you switch off show a friendly paused page, never an error.' },
];

const FEATURES = [
  { icon: Pencil, title: 'Edit after printing', body: 'Change destinations in seconds.' },
  { icon: List, title: 'Bulk links', body: 'Paste a list, get a code for every row.' },
  { icon: Calendar, title: 'Campaigns', body: 'One code that switches pages on schedule.' },
  { icon: ChartNoAxesColumn, title: 'Live analytics', body: 'Clicks, scans, countries and devices.' },
  { icon: CirclePause, title: 'Paused pages', body: 'Switched-off codes never show an error.' },
  { icon: Users, title: 'Teams', body: 'Invite editors and viewers per brand.' },
];

const QUESTIONS = [
  {
    q: 'What happens to a printed code if I switch it off?',
    a: 'Scanners see a friendly paused page with your brand. Switch it back on within 30 days and it works again — after that it’s deleted.',
  },
  {
    q: 'Can I change where a code goes after printing?',
    a: 'Yes, as often as you like. Type the new address and save: the printed code stays the same, and the next scan opens the new page.',
  },
  { q: 'Do I need a card to start?', a: 'No. Making, styling and saving codes is free. You add a card when you switch your first code on.' },
  {
    q: 'What’s the difference between a link and a campaign?',
    a: 'A link opens one page until you change it. A campaign changes pages by itself on the dates you pick, with a fallback page for the days in between.',
  },
  { q: 'Can my team use it?', a: 'Yes. Invite people as admins, editors or viewers, brand by brand. You pay for live codes, not for people.' },
  { q: 'Is Addey part of ProDesk?', a: 'Yes. Your Addey login is your ProDesk login, with the same brands, the same team and one bill for every app.' },
];

export function AddeyLanding() {
  usePublicPage('Addey — QR codes you can change after they’re printed');
  const [playing, setPlaying] = useState(false);
  const promo = useRef<HTMLDivElement>(null);
  const prices = useSitePrices();
  const code = prices?.addeyLiveCode;
  const campaign = prices?.addeyLiveCampaign;
  const codePrice = code ? formatPrice(code.amount, code.currency) : null;
  const campaignPrice = campaign ? formatPrice(campaign.amount, campaign.currency) : null;

  const watch = () => {
    setPlaying(true);
    promo.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#121414] antialiased">
      <AppNav app="addey" links={NAV} />
      <main>
        <Hero price={codePrice} onWatch={watch} />
        <div ref={promo} className={cn(SITE_COLUMN, 'pb-14 md:pb-[88px]')}>
          <PromoPanel
            app="addey"
            sub="Print a code, change where it goes, and see what happens."
            promo={PROMO}
            glow="#1f4a5c"
            playing={playing}
            onPlaying={setPlaying}
          />
        </div>
        <UseStrip />

        <section className="py-16 md:py-[112px]">
          <div className={SITE_COLUMN}>
            <Heading title="Printed it." grey="Then it changed." sub="Menus change, sales end, links break. A normal QR code is stuck forever — so you reprint." />
            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
              {PROBLEMS.map((p) => (
                <Point key={p.title} {...p} />
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="bg-[#f1fafd] py-16 md:py-[112px]">
          <div className={SITE_COLUMN}>
            <Heading title="Create. Print." blue="Change." sub="Three steps. The code you print never changes — where it goes does." />
            <div className="mt-10 md:mt-16">
              <Steps />
            </div>
          </div>
        </section>

        <section id="try" className="py-16 md:py-[120px]">
          <div className={SITE_COLUMN}>
            <Heading
              pill="Try it — right here"
              title="Make a code."
              grey="Then change it."
              sub="Style your QR, scan it with the phone, then change where it goes. Watch the code stay exactly the same."
            />
            <div className="mt-10 md:mt-16">
              <Playground price={codePrice} />
            </div>
          </div>
        </section>

        <section id="features" className="bg-[#f5f6f6] py-16 md:py-[120px]">
          <div className={SITE_COLUMN}>
            <Heading title="Everything a" grey="printed code needs." split />
            <div className="mt-8 grid grid-cols-2 gap-3 md:mt-12 md:gap-5 lg:grid-cols-[minmax(0,520fr)_minmax(0,288fr)_minmax(0,288fr)]">
              <div className="col-span-2 flex flex-col justify-end rounded-[22px] border border-[#e2e4e5] bg-[linear-gradient(150deg,#fff_25%,#e1f4fd)] p-6 md:p-10 lg:col-span-1 lg:row-span-3">
                <div className="flex gap-3 md:gap-4">
                  {STYLED.map((config) => (
                    <span key={config.dotStyle} className="rounded-[10px] bg-white p-1.5">
                      <DemoQr config={config} size={106} />
                    </span>
                  ))}
                </div>
                <h3 className="mt-10 text-[21px] font-semibold tracking-[-0.02em] md:mt-[70px] md:text-[26px]">Your QR. Your brand.</h3>
                <p className="mt-2.5 max-w-[400px] text-[15px] leading-6 text-[#5e6262] md:text-[17px] md:leading-[25px]">
                  Colours, dot styles, corners and a call-to-action frame. Sharp at any print size.
                </p>
              </div>
              {FEATURES.map((f) => (
                <Point key={f.title} {...f} />
              ))}
            </div>
          </div>
        </section>

        <Audiences />

        <section id="campaigns" className="bg-[linear-gradient(100deg,#121414,#2d3132)] py-16 text-white md:py-[120px]">
          <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,651px)]')}>
            <div>
              <SideHeading pill="Campaigns" title="One code." grey="Every campaign." dark />
              <p className="mt-5 max-w-[430px] text-[17px] leading-[27px] text-white/80">
                Schedule your sale, your launch and your fallback once. The printed code switches pages right on time.
              </p>
              <Link href="/signup" className={cn(SITE_BUTTON, 'mt-6 bg-white text-[#121414] hover:opacity-90')}>
                Schedule a campaign
              </Link>
              <p className="mt-5 text-[14px] text-white/70">
                {campaignPrice ? `${campaignPrice}/month while live, code included.` : 'Pay only while it’s live, code included.'}
              </p>
            </div>
            <CampaignYear />
          </div>
        </section>

        <section id="analytics" className="py-16 md:py-[120px]">
          <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,640fr)_minmax(0,424fr)] lg:gap-[72px]')}>
            <div className="lg:order-2">
              <SideHeading pill="Analytics" title="See every scan" grey="and every click." />
              <p className="mt-5 text-[17px] leading-[27px] text-[#5e6262]">Live numbers by day, country and device. Bots filtered out by default.</p>
            </div>
            <NumbersCard />
          </div>
        </section>

        <Pricing code={code} campaign={campaign} />
        <InsideProdesk />

        <section id="faq" className="py-16 md:py-[112px]">
          <div className="mx-auto w-full max-w-[920px] px-5">
            <div className="mb-9">
              <Heading title="Questions" />
            </div>
            <Questions items={QUESTIONS} />
          </div>
        </section>

        <section className="relative overflow-hidden bg-black text-center text-white">
          <Backdrop variant="closing" />
          <div className={cn(SITE_COLUMN, 'relative py-14 md:py-[118px]')}>
            <h2 className="text-[31px] font-semibold leading-[34px] tracking-[-0.04em] md:text-[54px] md:leading-[57px]">
              Your next QR code
              <br />
              <span className="text-[#7c8080]">shouldn’t need a reprint.</span>
            </h2>
            <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row sm:gap-3 md:mt-8">
              <Link href="/signup" className={cn(SITE_BUTTON, BLUE)}>
                Start free
              </Link>
              <a href="#pricing" className={cn(SITE_BUTTON, 'border border-white px-6 font-medium hover:bg-white/10')}>
                See pricing
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer currency={code?.currency} />
    </div>
  );
}

function Hero({ price, onWatch }: { price: string | null; onWatch: () => void }) {
  return (
    <div className="border-t border-[#eef0f0]">
      <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-6 py-12 md:py-[84px] lg:grid-cols-[minmax(0,1fr)_minmax(0,512px)] lg:gap-12')}>
        <div>
          <a
            href={prodeskSite()}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-[#e2e4e5] bg-[#f5f6f6] px-3 text-[11.5px] text-[#4b4f4f] transition-colors hover:bg-[#eceeee] sm:px-3.5 sm:text-[13px]"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--app)]" /> Part of ProDesk · one login for every business tool
            <ArrowRight className="h-3.5 w-3.5 shrink-0 max-sm:hidden" aria-hidden />
          </a>
          <h1 className="mt-6 text-[41px] font-semibold leading-[43px] tracking-[-0.05em] md:mt-8 md:text-[78px] md:leading-[78px]">
            Print once.
            <br />
            <span className="text-[#a5a9a9]">Change it forever.</span>
          </h1>
          <p className="mt-6 max-w-[560px] text-[17px] leading-[26px] text-[#5e6262] md:mt-8 md:text-[19px] md:leading-[29px]">
            QR codes and short links you can change after they’re printed. Schedule campaigns, brand every code and see every scan.
          </p>
          <div className="mt-6 flex gap-2.5 md:mt-7 md:gap-3">
            <Link href="/signup" className={cn(SITE_BUTTON, BLUE, 'whitespace-nowrap max-sm:flex-1 max-sm:px-2')}>
              Start free — no card
            </Link>
            <button
              type="button"
              onClick={onWatch}
              className={cn(SITE_BUTTON, 'whitespace-nowrap border border-[#121414] px-6 hover:bg-[#f5f6f6] max-sm:flex-1 max-sm:px-2')}
            >
              <Play className="h-4 w-4" fill="currentColor" aria-hidden /> Watch {promoSeconds(PROMO)}s
            </button>
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] sm:gap-x-5 sm:text-[13.5px] text-[#4b4f4f] md:mt-7">
            {['Free to build', price ? `${price} per live code / month` : 'Pay only for live codes', 'PNG + SVG'].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#0e7ca8]" strokeWidth={2.6} aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </div>
        <Fit width={512} height={500} className="mx-auto">
          <HeroPicture />
        </Fit>
      </div>
    </div>
  );
}

/** Who it's for, sliding past. Half of it is wider than any screen, so it never runs out. */
function UseStrip() {
  return (
    <div className="overflow-hidden border-y border-[#e2e4e5] py-6" role="img" aria-label={`For ${USES.join(', ')}`}>
      <div className="flex w-max motion-safe:animate-[pd-marquee_96s_linear_infinite]">
        {[...USES, ...USES, ...USES, ...USES].map((use, i) => (
          <span key={i} className="flex items-center text-[17px] text-[#8f9494] md:text-[18px]">
            {use}
            <span className="mx-9 h-2 w-2 rotate-45 bg-[var(--app)]" />
          </span>
        ))}
      </div>
    </div>
  );
}

function Point({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <article className="rounded-[20px] border border-[#e2e4e5] bg-white p-5 md:p-6">
      <span className="grid h-[42px] w-[42px] place-items-center rounded-[11px] bg-[#e3f6fd] text-[#136f95]">
        <Icon className="h-[21px] w-[21px]" strokeWidth={1.8} aria-hidden />
      </span>
      <h3 className="mt-4 text-[17px] font-semibold leading-6 tracking-[-0.01em] md:text-[19px]">{title}</h3>
      <p className="mt-2 text-[14px] leading-[21px] text-[#5e6262] md:text-[15px] md:leading-[22px]">{body}</p>
    </article>
  );
}
