/** The email apps someone can put their signature in, and what to press in each. */
import type { ReactNode } from 'react';
import { Code2 } from '@shared/components/icons';
import type { EmailApp } from '@server/modules/signatures/install-status';

const Gmail = () => (
  <svg viewBox="0 0 48 48" className="h-6 w-6" aria-hidden>
    <path fill="#4caf50" d="M45 16.2l-5 2.75-5 4.75L35 40h7a3 3 0 0 0 3-3V16.2z" />
    <path fill="#1e88e5" d="M3 16.2l3.614 1.71L13 23.7V40H6a3 3 0 0 1-3-3V16.2z" />
    <polygon fill="#e53935" points="35,11.2 24,19.45 13,11.2 12,17 13,23.7 24,31.95 35,23.7 36,17" />
    <path fill="#c62828" d="M3 12.298V16.2l10 7.5V11.2L9.876 8.859C6.981 6.689 3 8.757 3 12.298z" />
    <path fill="#fbc02d" d="M45 12.298V16.2l-10 7.5V11.2l3.124-2.341C41.019 6.689 45 8.757 45 12.298z" />
  </svg>
);

const Outlook = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
    <path fill="#28a8ea" d="M13 7h8.5A1.5 1.5 0 0 1 23 8.5v7A1.5 1.5 0 0 1 21.5 17H13z" />
    <path fill="none" stroke="#fff" strokeWidth="1" strokeLinejoin="round" d="M13.4 8.4 18 11.6l4.6-3.2" />
    <rect x="1" y="4.5" width="12.4" height="15" rx="2.4" fill="#0364b8" />
    <ellipse cx="7.2" cy="12" rx="3.2" ry="4" fill="none" stroke="#fff" strokeWidth="2" />
  </svg>
);

const AppleMail = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
    <rect x="1" y="1" width="22" height="22" rx="5.5" fill="#1d9bf6" />
    <path fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" d="M4.5 7.5h15v9.5h-15zM4.8 8l7.2 5.4L19.2 8" />
  </svg>
);

const Other = () => (
  <span className="grid h-6 w-6 place-items-center rounded-[6px] bg-[#121414] text-white">
    <Code2 className="h-3.5 w-3.5" aria-hidden />
  </span>
);

export interface EmailAppGuide {
  id: EmailApp;
  name: string;
  where: string;
  copy: string;
  logo: () => ReactNode;
  /** Where to open its signature settings, when that's a web page. */
  open?: { label: string; href: string };
  /** One list for each place it runs. */
  steps: { on: string; list: string[] }[];
}

export const EMAIL_APP_GUIDES: EmailAppGuide[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    where: 'On the web · rich signature',
    copy: 'Copy for Gmail',
    logo: Gmail,
    open: { label: 'Open Gmail settings', href: 'https://mail.google.com/mail/u/0/#settings/general' },
    steps: [
      {
        on: 'Computer',
        list: [
          'Open Gmail, press the gear at the top right and choose “See all settings”.',
          'Scroll down to “Signature” and press “Create new”. Give it any name.',
          'Click in the empty box and paste (Ctrl V, or ⌘ V on a Mac).',
          'Under “Signature defaults”, choose it for new emails and for replies.',
          'Scroll to the bottom and press “Save changes”.',
        ],
      },
      {
        on: 'Phone',
        list: [
          'The Gmail app only takes words, no pictures or links. So set up your signature on a computer first.',
          'In the app, open Settings, choose your account and tap “Mobile signature”.',
          'Type your name and number there, or leave it off.',
        ],
      },
    ],
  },
  {
    id: 'outlook',
    name: 'Outlook',
    where: 'Web, new Outlook & Windows',
    copy: 'Copy for Outlook',
    logo: Outlook,
    open: { label: 'Open Outlook settings', href: 'https://outlook.office.com/mail/options/accounts/signatures' },
    steps: [
      {
        on: 'Web & new Outlook',
        list: [
          'Press the gear at the top right, then “Accounts” and “Signatures”.',
          'Press “New signature” and give it any name.',
          'Click in the empty box and paste (Ctrl V, or ⌘ V on a Mac).',
          'Choose it for new messages and for replies, then press “Save”.',
        ],
      },
      {
        on: 'Classic Outlook',
        list: [
          'Press “File”, “Options”, “Mail” and then “Signatures…”.',
          'Press “New” and give it any name.',
          'Click in the big box and paste with Ctrl V.',
          'On the right, choose it for new messages and for replies, then press “OK”.',
        ],
      },
      {
        on: 'Phone',
        list: [
          'In the Outlook app, tap your picture, then the gear.',
          'Tap “Signature”, clear what’s there and paste.',
          'Some phones keep only the words. If so, your full signature still shows when you write from a computer.',
        ],
      },
    ],
  },
  {
    id: 'apple',
    name: 'Apple Mail',
    where: 'Mac, iPhone & iPad',
    copy: 'Copy for Apple Mail',
    logo: AppleMail,
    steps: [
      {
        on: 'Mac',
        list: [
          'In Mail, open “Mail”, “Settings…” and then “Signatures”.',
          'Choose your account and press +.',
          'Untick “Always match my default message font”.',
          'Click in the box on the right, clear it and paste with ⌘ V. Pictures may only show once you write an email.',
          'Next to “Choose Signature”, pick the new one.',
        ],
      },
      {
        on: 'iPhone & iPad',
        list: [
          'Open this page on your iPhone or iPad and copy from here.',
          'Open Settings, then “Apps”, “Mail” and “Signature”.',
          'Clear what’s there and paste.',
          'If it looks plain, shake your phone and tap “Undo”. That brings the colours and pictures back.',
        ],
      },
    ],
  },
  {
    id: 'other',
    name: 'Anything else',
    where: 'For any app that takes HTML',
    copy: 'Copy HTML',
    logo: Other,
    steps: [
      {
        on: 'Any app',
        list: [
          'Open your email app’s settings and find “Signature”.',
          'Look for a way to edit the source. It’s often called “HTML” or shown as <>.',
          'Paste there and save.',
          'No such button? Go back, choose “Copy for Gmail” and paste that instead.',
        ],
      },
    ],
  },
];

export const guideFor = (app: EmailApp) => EMAIL_APP_GUIDES.find((g) => g.id === app)!;
