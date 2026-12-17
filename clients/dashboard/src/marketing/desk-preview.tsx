import { ProdeskMark, ProdeskWordmark } from '@shared/components/prodesk/prodesk-logo';

/**
 * The picture of the dashboard that rises out of the hero. One SVG, so it
 * shrinks to a phone as a picture does instead of reflowing. It is cropped at
 * the bottom on purpose — the section edge cuts it off.
 */
const FONT = 'Inter, ui-sans-serif, system-ui, sans-serif';
const INK = '#0a0a0a';
const GREY = '#6c7272';
const LINE = '#e6e9e9';

function T({
  x,
  y,
  size = 12,
  weight = 400,
  fill = INK,
  spacing,
  anchor,
  children,
}: {
  x: number;
  y: number;
  size?: number;
  weight?: number;
  fill?: string;
  spacing?: number;
  anchor?: 'start' | 'middle' | 'end';
  children: string;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      fill={fill}
      letterSpacing={spacing}
      textAnchor={anchor}
    >
      {children}
    </text>
  );
}

const NAV = ['Your records', 'Power tools', 'People & Access'];

export function DeskPreview({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1136 518"
      className={className}
      fontFamily={FONT}
      role="img"
      aria-label="The ProDesk dashboard"
    >
      <defs>
        <linearGradient id="dp-hero" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e4e4e4" />
          <stop offset="0.5" stopColor="#dadada" />
          <stop offset="1" stopColor="#cfcfcf" />
        </linearGradient>
        <clipPath id="dp-frame">
          <path d="M0 20Q0 0 20 0H1116Q1136 0 1136 20V518H0Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#dp-frame)">
        <rect width="1136" height="518" fill="#f5f6f6" />

        {/* Announcement bar */}
        <rect width="1136" height="26" fill={INK} />
        <T x={390} y={16.5} size={9.5} fill="#d9dcdc">
          New: SigKitt is live — email signatures for your whole team
        </T>
        <rect x="684" y="4.500" width="53" height="17" rx="4" fill="#4a4d4d" />
        <T x={691} y={16.500} size={9.5} fill="#fff">
          Try it →
        </T>
        <path d="M1109 10l6 6M1115 10l-6 6" stroke="#fff" strokeWidth="1" />

        {/* Sidebar */}
        <rect y="26" width="165" height="492" fill="#fff" />
        <rect x="17" y="45" width="20" height="20" rx="5" fill={INK} />
        <svg x="21" y="49" width="12" height="12" color="#fff">
          <ProdeskMark />
        </svg>
        <svg x="44" y="51" width="56" height="8" color={INK}>
          <ProdeskWordmark />
        </svg>
        <rect x="142" y="50" width="9" height="9" rx="1.500" fill="none" stroke={GREY} />
        <path d="M145.500 50v9" stroke={GREY} />
        <T x={18} y={105} size={7.500} fill={GREY} spacing={0.4}>
          WORKSPACE
        </T>
        <rect x="10" y="115" width="147" height="28" rx="4" fill={INK} />
        <path
          d="M20 124h4v4h-4zM26 124h4v4h-4zM20 130h4v4h-4zM26 130h4v4h-4z"
          fill="none"
          stroke="#fff"
        />
        <T x={40} y={133} size={11.500} weight={600} fill="#fff">
          Dashboard
        </T>
        <rect x="148" y="126" width="3" height="6" rx="1" fill="#fff" />
        {NAV.map((label, i) => (
          <g key={label}>
            <rect
              x="20"
              y={157 + i * 33}
              width="10"
              height="9"
              rx="2"
              fill="none"
              stroke={GREY}
            />
            <T x={40} y={166 + i * 33} size={11.500} fill={GREY}>
              {label}
            </T>
          </g>
        ))}
        <rect x="13" y="333" width="141" height="124" rx="8" fill="#efefed" stroke={LINE} />
        <path d="M29 347l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z" fill={INK} />
        <T x={43} y={356} size={11.500} weight={600}>
          AI Strategist
        </T>
        <T x={23} y={379} size={8.500} fill={GREY}>
          Get smart, actionable
        </T>
        <T x={23} y={391} size={8.500} fill={GREY}>
          strategies to grow your brand
        </T>
        <T x={23} y={403} size={8.500} fill={GREY}>
          faster.
        </T>
        <rect x="23" y="420" width="121" height="25" rx="4" fill={INK} />
        <T x={83} y={436} size={9} fill="#fff" anchor="middle">
          Try now →
        </T>

        {/* Top bar */}
        <rect x="165" y="26" width="971" height="59" fill="#fff" />
        <T x={204} y={59} size={11.500} weight={500}>
          Dashboard
        </T>
        <rect x="448" y="40" width="408" height="30" rx="5" fill="#f5f6f6" stroke={LINE} />
        <circle cx="463" cy="54" r="3.500" fill="none" stroke={GREY} />
        <path d="M466 57l3 3" stroke={GREY} />
        <T x={477} y={58.500} size={10.500} fill={GREY}>
          Search for any tool
        </T>
        <rect x="813" y="47" width="32" height="16" rx="4" fill="#fff" stroke={LINE} />
        <T x={829} y={58.500} size={8.500} fill={GREY} anchor="middle">
          ⌘ K
        </T>
        <path d="M928 49l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z" fill="none" stroke={INK} />
        <path d="M967 60h10l-1.500-2.500v-4a3.500 3.500 0 0 0-7 0v4z" fill="none" stroke={INK} />
        <circle cx="978" cy="50" r="1.700" fill={INK} />
        <circle cx="1060" cy="55" r="14" fill="#5e4ab8" />
        <T x={1060} y={59} size={10.500} fill="#fff" anchor="middle">
          A
        </T>
        <path d="M1085 54l2.500 2.500 2.500-2.500" fill="none" stroke={INK} />

        {/* Welcome banner */}
        <rect x="204" y="106" width="894" height="215" rx="12" fill="url(#dp-hero)" />
        <T x={243} y={173} size={7.500} spacing={0.600}>
          WELCOME TO PRODESK
        </T>
        <T x={243} y={212} size={26} weight={600} spacing={-1}>
          Good work starts with a clear desk.
        </T>
        <T x={243} y={244} size={26} weight={600} spacing={-1}>
          Your agency, all in one place.
        </T>
        <rect x="870" y="133" width="200" height="158" rx="6" fill="#767e7c" />
        {[
          'Prodesk keeps your clients,',
          'projects, people, and brand',
          'workflows organised so your',
          'team can focus on the work that',
          'matters.',
        ].map((line, i) => (
          <T key={line} x={894} y={161 + i * 13.600} size={9.500} fill="#fff">
            {line}
          </T>
        ))}
        <rect x="894" y="235" width="102" height="27" rx="5" fill="#fff" />
        <T x={910} y={252} size={9.500} weight={500}>
          Watch demo
        </T>
        <path d="M975 244.500l6 4-6 4z" fill="none" stroke={INK} />

        {/* Set up profile */}
        <rect x="204" y="322" width="894" height="82" rx="10" fill="#fff" stroke={LINE} />
        <rect x="220" y="347" width="32" height="32" rx="7" fill="#e6e8e8" />
        <circle cx="236" cy="360" r="3" fill="none" stroke={INK} />
        <path d="M230 370c0-4 12-4 12 0" fill="none" stroke={INK} />
        <T x={265} y={352} size={13.500} weight={600}>
          Set up profile
        </T>
        <T x={265} y={371} size={8.500} fill={GREY}>
          Complete a few quick steps to get the most out of
        </T>
        <T x={265} y={383} size={8.500} fill={GREY}>
          ProDesk
        </T>
        <T x={555} y={351} size={8.500} fill={GREY}>
          2 of 5 completed
        </T>
        <T x={837} y={351} size={11} weight={600} anchor="end">
          40%
        </T>
        <rect x="555" y="367" width="282" height="4" rx="2" fill="#e3e6e6" />
        <rect x="555" y="367" width="113" height="4" rx="2" fill="#4a4d4d" />
        <rect x="924" y="349" width="156" height="30" rx="5" fill="#565858" />
        <T x={1002} y={367} size={9.500} fill="#fff" anchor="middle">
          Continue setup →
        </T>

        {/* Workspace + Strategist */}
        <rect x="204" y="420" width="510" height="130" rx="10" fill="#fff" stroke={LINE} />
        <T x={220} y={447} size={12} weight={600}>
          Your workspace
        </T>
        <rect x="608" y="434" width="90" height="18" rx="6" fill="#f2f3f3" />
        <T x={653} y={446} size={7} fill={GREY} spacing={0.800} anchor="middle">
          GETTING STARTED
        </T>
        {[-1, 0, 1].map((i) => (
          <g key={i} transform={`translate(${459 + i * 34} 478) rotate(${i * 7})`}>
            <rect x="-17" y="0" width="34" height="48" rx="4" fill="#f4f5f5" stroke={LINE} />
            <rect x="-9" y="10" width="9" height="9" rx="2" fill="#d4d8d8" />
            <path d="M-9 26h18M-9 31h14" stroke="#dde0e0" strokeWidth="2" />
          </g>
        ))}
        <rect x="729" y="420" width="369" height="130" rx="10" fill="#fff" stroke="#d3e4dc" />
        <rect x="745" y="434" width="24" height="24" rx="5" fill={INK} />
        <path d="M757 439.500l1.700 4.800 4.800 1.700-4.800 1.700-1.700 4.800-1.700-4.800-4.800-1.700 4.800-1.700z" fill="#fff" />
        <T x={777} y={450} size={13.500} weight={600}>
          AI Strategist
        </T>
        <path d="M1071 441h4v4M1069 451h-4v-4M1075 441l-4 4M1065 451l4-4" fill="none" stroke={GREY} />
        <T x={745} y={480} size={8.800} fill={GREY}>
          Your AI strategist helps you turn ideas into action with strategies, content
        </T>
        <T x={745} y={493} size={8.800} fill={GREY}>
          and insights built for your brand.
        </T>
      </g>
    </svg>
  );
}
