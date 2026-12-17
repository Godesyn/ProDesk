/* The catalogue of older tools, and the shapes the screens share. */

import { PRODESK_ORIGINS } from '@shared/lib/origins';

/**
 * Apps that live in their own standalone frontends rather than as in-suite
 * screens (hosts from @shared/lib/origins). Clicks and deep links to /app/<id>
 * open them in a window over the page (desk/app-window.tsx). When the target frontend is hosted on a
 * different domain the session is carried across via a one-time hand-off
 * token (see @shared/auth/use-cross-app).
 */
export const CROSS_APP_HOSTS: Record<string, string | undefined> = {
  'url-qr': PRODESK_ORIGINS.links, // Links & QR → Links/Adeyy frontend
  quotes: PRODESK_ORIGINS.payments, // Quick quotes → Payments/EziQuotes frontend
  reviews: PRODESK_ORIGINS.reviews, // Customer reviews → Reviews/Verdiict frontend
  signatures: PRODESK_ORIGINS.signatures, // Email signatures → Signatures/SIGKITT frontend
  logo: PRODESK_ORIGINS.logo, // Logo Studio → Logo frontend (brand-genesis engine)
};

export interface Brand {
  id: string;
  name: string;
  mono: string;
  shape: 'rich' | 'small' | 'new';
  peer?: string;
  type: string;
  colour: string;
  status: Record<string, string>;
  /** The brand's uploaded logo (brands.logoUrl), shown in place of the mono mark when set. */
  logo?: string;
  /** The brand's dedicated AI assistant thread (brands.chatbotThreadId). Null for
   *  legacy brands created before the AI thread feature — ensured on demand. */
  chatbotThreadId?: string | null;
  /** The brand's derived "shadow" agency (brands.derivedToAgencyId). Services the
   *  brand publishes are created under this agency. Null until the brand has one
   *  (auto-created on brand creation; backfilled for older brands). */
  derivedAgencyId?: string | null;
}

export interface SuiteApp {
  id: string;
  group: string;
  kind: 'source' | 'surface' | 'service';
  name: string;
  icon?: string;
  tool?: string;
  tag: string;
  tags?: string[];
  brand?: string;
  href?: string;
  build?: boolean;
  pulls?: string[];
  logo?: string;
  dot?: string;
  stage?: string;
  agencyOnly?: boolean;
  comingSoon?: boolean;
}

export interface Vendor {
  name: string;
  initials: string;
  email: string;
  plan: string;
  team: number;
  /** The user's profile photo (users.profileUrl), shown in place of initials when set. */
  profileUrl?: string;
}

export const APPS: SuiteApp[] = [
  // ===== Your record (sources of truth) =====
  {
    id: 'strategy',
    group: 'Your record',
    kind: 'source',
    name: 'Growth strategy',
    icon: 'strategy',
    tool: 'strategy',
    tag: 'Your AI growth plan — generate, edit and run with it',
    tags: ['Manage'],
  },
  {
    id: 'brand-hub',
    group: 'Your record',
    kind: 'source',
    name: 'Brand kit',
    icon: 'brand',
    tool: 'brand',
    tag: 'Logo, colours, type and voice — used everywhere you appear',
    tags: ['Content'],
  },
  {
    id: 'product-hub',
    group: 'Your record',
    kind: 'source',
    name: 'Services',
    icon: 'product',
    tool: 'products',
    tag: 'Every service you sell, in one catalogue. Drops into quotes, proposals, print',
    tags: ['Sales', 'Manage'],
  },
  {
    id: 'people',
    group: 'Your record',
    kind: 'source',
    name: 'Team & people',
    icon: 'team',
    tool: 'people',
    tag: 'Everyone in the business — names, roles, details',
    tags: ['Manage'],
  },
  {
    id: 'info-hub',
    group: 'Your record',
    kind: 'source',
    name: 'Company info',
    icon: 'building',
    tool: 'company',
    tag: 'ABN, addresses, hours, policies — the facts everything pulls from',
    tags: ['Manage'],
  },
  {
    id: 'documents',
    group: 'Your record',
    kind: 'source',
    name: 'Docs & files',
    icon: 'document',
    tool: 'documents',
    tag: 'Signed contracts, T&Cs and SOWs — the canonical store',
    tags: ['Manage'],
    comingSoon: true,
  },
  {
    id: 'dam',
    group: 'Your record',
    kind: 'source',
    name: 'Files & assets',
    icon: 'dam',
    tool: 'files',
    tag: 'Every file, once. Reuse anywhere — or send to print',
    tags: ['Content', 'Manage'],
  },
  {
    id: 'password-hub',
    group: 'Your record',
    kind: 'source',
    name: 'Password vault',
    icon: 'password',
    tool: 'passwords',
    brand: 'Keymastr',
    tag: "A secure vault for the business's credentials",
    tags: ['Manage'],
    comingSoon: true,
  },

  // ===== Create & send (surfaces) =====
  {
    id: 'proposals',
    group: 'Create & send',
    kind: 'surface',
    name: 'Proposals',
    icon: 'proposals',
    tool: 'proposals',
    brand: 'Strategistic',
    tag: 'Send, sign and get paid',
    tags: ['Sales', 'Clients'],
    pulls: ['product-hub', 'people', 'brand-hub', 'documents'],
    comingSoon: true,
  },
  {
    id: 'quotes',
    group: 'Create & send',
    kind: 'surface',
    name: 'Quick quotes',
    icon: 'proposals',
    tool: 'links',
    brand: 'Eziquotes',
    tag: 'Fast, itemised quotes — priced straight from your catalogue',
    tags: ['Sales', 'Clients'],
    pulls: ['product-hub', 'brand-hub'],
  },
  {
    id: 'logo',
    group: 'Create & send',
    kind: 'surface',
    name: 'Logo Studio',
    icon: 'sparkle',
    tool: 'brand',
    tag: 'AI logo builder — one mark, then a whole identity your other tools inherit',
    tags: ['Content', 'Marketing'],
    pulls: ['brand-hub'],
  },
  {
    id: 'signatures',
    group: 'Create & send',
    kind: 'surface',
    name: 'Email signatures',
    icon: 'signature',
    tool: 'signatures',
    brand: 'Sigkitt',
    tag: 'Email signatures, built from People and Brand',
    tags: ['Content'],
    pulls: ['people', 'brand-hub'],
  },
  {
    id: 'printing',
    group: 'Create & send',
    kind: 'surface',
    name: 'Print Shop',
    icon: 'printer',
    tool: 'print',
    tag: 'Business cards, brochures and more — auto-filled from your record',
    tags: ['Marketing', 'Content'],
    pulls: ['people', 'brand-hub', 'dam'],
  },
  {
    id: 'url-qr',
    group: 'Create & send',
    kind: 'surface',
    name: 'Links & QR',
    icon: 'qr',
    tool: 'crm',
    brand: 'Adeyy',
    tag: 'Short links and QR codes in your brand colours — print once, change forever',
    tags: ['Marketing'],
    pulls: ['brand-hub'],
  },
  {
    id: 'ooh',
    group: 'Create & send',
    kind: 'surface',
    name: 'Media buying',
    icon: 'ooh',
    tool: 'ooh',
    brand: 'Adwyre',
    tag: 'Book ads yourself — OOH, TV, radio and print, all in one place',
    tags: ['Marketing', 'Advertise'],
    pulls: ['brand-hub', 'documents'],
  },
  {
    id: 'downsizer',
    group: 'Create & send',
    kind: 'surface',
    name: 'Resize & convert',
    icon: 'image',
    tool: 'resize',
    tag: 'Resize, upscale and convert files in seconds',
    tags: ['Content'],
    pulls: ['dam'],
    comingSoon: true,
  },

  // ===== Grow & connect (surfaces) =====
  {
    id: 'crm',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Sales CRM',
    icon: 'crm',
    tool: 'crm',
    tag: 'Contacts and pipeline',
    tags: ['Sales', 'Clients', 'Manage'],
    pulls: ['people'],
    comingSoon: true,
  },
  {
    id: 'reviews',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Customer reviews',
    icon: 'reviews',
    tool: 'reviews',
    brand: 'Verdiict',
    tag: 'Ask for the verdiict at checkout — collect and reply to reviews',
    tags: ['Clients', 'Marketing'],
    pulls: ['brand-hub'],
  },
  {
    id: 'raated',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Ratings score',
    icon: 'raated',
    tool: 'raated',
    brand: 'Raated',
    tag: 'Every rating, every channel — one score out of 100',
    tags: ['Clients', 'Marketing'],
    pulls: ['brand-hub'],
  },
  {
    id: 'meeting-booker',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Bookings',
    icon: 'calendar',
    tool: 'bookings',
    tag: 'Share availability and take bookings',
    tags: ['Clients', 'Sales'],
    pulls: ['people', 'brand-hub'],
  },
  {
    id: 'talent',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Labour hire',
    icon: 'talent',
    tool: 'fractional',
    tag: 'Engage a fractional marketer, designer or copywriter — ongoing',
    tags: ['Manage', 'Marketing'],
    pulls: [],
    comingSoon: true,
  },
  {
    id: 'advice',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Expert advice',
    icon: 'advice',
    tool: 'advice',
    tag: 'Guidance when you need it',
    tags: ['Manage'],
    pulls: [],
    comingSoon: true,
  },
  {
    id: 'aggyl-pm',
    group: 'Grow & connect',
    kind: 'surface',
    name: 'Project management',
    icon: 'tasks',
    tool: 'email',
    brand: 'Aggyl',
    tag: "Agile projects, roadmaps and tasks — issued straight to each person's Aggyl",
    tags: ['Manage'],
    pulls: ['people'],
  },

  // ===== Specialists =====
  {
    id: 'mentiis',
    group: 'Specialists',
    kind: 'service',
    name: 'Corporate advisory',
    brand: 'Mentiis',
    dot: '#5aa916',
    stage: 'Incubate · Facilitate',
    tag: 'Corporate advisory — strategy, capital raising, M&A and restructuring',
    tags: ['Manage'],
  },
  {
    id: 'zilophone',
    group: 'Specialists',
    kind: 'service',
    name: 'Phone systems',
    brand: 'Zilophone',
    dot: '#37c6d8',
    stage: 'Incubate',
    tag: 'Telecoms — 1300 numbers, IVR, cloud telephony and infrastructure',
    tags: ['Manage'],
  },
  {
    id: 'dmayn',
    group: 'Specialists',
    kind: 'service',
    name: 'Domain names',
    brand: 'Dmayn',
    dot: '#0e3a5f',
    stage: 'Incubate',
    tag: 'Register domains and buy premium curated names — a white-label registrar',
    tags: ['Manage'],
  },
  {
    id: 'sccrol',
    group: 'Specialists',
    kind: 'service',
    name: 'Web & apps',
    brand: 'Sccrol',
    agencyOnly: true,
    dot: '#2e3a3f',
    stage: 'Create',
    tag: 'Web, app and digital product builds — with an AI agent for editing',
    tags: ['Content'],
  },
  {
    id: 'fllrt',
    group: 'Specialists',
    kind: 'service',
    name: 'Public relations',
    brand: 'Fllrt',
    dot: '#f76b6b',
    stage: 'Accelerate',
    tag: 'Public relations — craft angles, develop a release, send it via PR Newswire',
    tags: ['Marketing'],
  },
  {
    id: 'whunda',
    group: 'Specialists',
    kind: 'service',
    name: 'Digital marketing',
    brand: 'Whunda',
    dot: '#f47b3c',
    stage: 'Accelerate',
    tag: 'Digital marketing — search, social, paid and organic growth',
    tags: ['Marketing', 'Advertise'],
    comingSoon: true,
  },
  {
    id: 'fylmr',
    group: 'Specialists',
    kind: 'service',
    name: 'Film & photo',
    brand: 'Fylmr',
    dot: '#141414',
    stage: 'Create',
    tag: 'Hire camera operators and photographers worldwide — film and photo',
    tags: ['Content'],
  },
  {
    id: 'fuyse',
    group: 'Specialists',
    kind: 'service',
    name: 'Software dev',
    brand: 'Fuyse',
    dot: '#3b5bdb',
    stage: 'Create',
    tag: 'Advanced software engineering and complex application builds',
    tags: ['Content'],
  },
  {
    id: 'cnxon',
    group: 'Specialists',
    kind: 'service',
    name: 'Automation',
    brand: 'Cnxon',
    dot: '#8fb0a3',
    stage: 'Create · Operate',
    tag: 'Business automation, SaaS management and workflow integration',
    tags: ['Manage'],
  },
  {
    id: 'sellx',
    group: 'Specialists',
    kind: 'service',
    name: 'Sales & BD',
    brand: 'Sellx',
    dot: '#e8252d',
    stage: 'Accelerate',
    tag: 'Sales and business development — outbound, direct and strategy',
    tags: ['Sales'],
  },
  {
    id: 'xppoz',
    group: 'Specialists',
    kind: 'service',
    name: 'Events',
    brand: 'Xppoz',
    dot: '#4a2f6b',
    stage: 'Motivate',
    tag: 'Functions and events — activations and experiential marketing',
    tags: ['Marketing'],
  },
  {
    id: 'entayn',
    group: 'Specialists',
    kind: 'service',
    name: 'Memberships',
    brand: 'Entayn',
    dot: '#7fa8e8',
    stage: 'Motivate',
    tag: 'Memberships, competitions, incentives, influencer and affiliate',
    tags: ['Marketing', 'Clients'],
  },
  {
    id: 'paakr',
    group: 'Specialists',
    kind: 'service',
    name: 'Logistics',
    brand: 'Paakr',
    dot: '#4a5560',
    stage: 'Operate',
    tag: '3PL and logistics — warehousing, fulfilment and supply chain',
    tags: ['Manage'],
  },
  {
    id: 'sqeze',
    group: 'Specialists',
    kind: 'service',
    name: 'Bookkeeping',
    brand: 'Sqeze',
    dot: '#e6c200',
    stage: 'Operate · Evaluate',
    tag: 'Bookkeeping, financial reporting and business health monitoring',
    tags: ['Manage'],
    comingSoon: true,
  },
  {
    id: 'servint',
    group: 'Specialists',
    kind: 'service',
    name: 'HR & recruiting',
    brand: 'Servint',
    dot: '#cf9ae0',
    stage: 'Operate',
    tag: 'HR and recruitment — workforce planning, people ops and templates',
    tags: ['Manage'],
    comingSoon: true,
  },
];

/* ===== Wordmark tiles — each app's coloured "app icon" ===== */
export const TILE_BG: Record<string, string> = {
  strategy: '#0E0E0C',
  'brand-hub': '#d200fe',
  'product-hub': '#22b14c',
  people: '#18cee6',
  'info-hub': '#4b67d8',
  documents: '#c98a2b',
  dam: '#ccba14',
  'password-hub': '#336dfe',
  proposals: '#09d982',
  quotes: '#04d5b0',
  logo: '#ff5227',
  signatures: '#6e5afe',
  printing: '#ff0e62',
  'url-qr': '#12c5fe',
  ooh: '#ff069c',
  downsizer: '#e7ad01',
  crm: '#1aa3c9',
  reviews: '#fe9b03',
  raated: '#e8252d',
  'meeting-booker': '#9938fe',
  talent: '#13d1cd',
  advice: '#ff0cde',
  'aggyl-pm': '#9bbf00',
  aggyl: '#9bbf00',
};
export const TILE_WM: Record<string, string> = {
  strategy: 'Strategy',
  'brand-hub': 'Brand',
  'product-hub': 'Services',
  people: 'People',
  'info-hub': 'Company',
  documents: 'Locker',
  dam: 'Files',
  'password-hub': 'Keymastr',
  proposals: 'Strategistic',
  quotes: 'Eziquotes',
  logo: 'Logo',
  signatures: 'Sigkitt',
  printing: 'Print',
  'url-qr': 'Adeyy',
  ooh: 'Adwyre',
  downsizer: 'Resize',
  crm: 'CRM',
  reviews: 'Verdiict',
  raated: 'Raated',
  'meeting-booker': 'Bookings',
  talent: 'Labour',
  advice: 'Advice',
  'aggyl-pm': 'Aggyl',
  aggyl: 'Aggyl',
};

export function appTile(app?: Partial<SuiteApp> | null): {
  bg: string;
  wm: string;
  fg: string;
} {
  const bg =
    (app && app.dot) ||
    (app && app.id ? TILE_BG[app.id] : undefined) ||
    '#0E0E0C';
  const wm =
    (app && app.brand) ||
    (app && app.id ? TILE_WM[app.id] : undefined) ||
    ((app && app.name) || '').split(' ')[0];
  const h = bg.replace('#', '');
  const r = parseInt(h.substr(0, 2), 16),
    g = parseInt(h.substr(2, 2), 16),
    b = parseInt(h.substr(4, 2), 16);
  const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return { bg, wm, fg: L > 0.62 ? '#0E0E0C' : '#FBFAF4' };
}
