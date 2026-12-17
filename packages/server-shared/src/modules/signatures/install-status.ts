/** Has someone put their signature in their email app? Pure; shared with the screens. */

export const EMAIL_APPS = ['gmail', 'outlook', 'apple', 'other'] as const;
export type EmailApp = (typeof EMAIL_APPS)[number];

export const EMAIL_APP_NAMES: Record<EmailApp, string> = {
  gmail: 'Gmail',
  outlook: 'Outlook',
  apple: 'Apple Mail',
  other: 'another app',
};

export type InstallStatus =
  /** Their seat starts once a card is added. */
  | 'waiting'
  | 'not-installed'
  /** We've emailed them the steps and they haven't opened the link yet. */
  | 'invited'
  /** Installed, but the design has changed since: they need to copy it again. */
  | 'old-design'
  | 'installed';

export function installStatus(
  person: { isActive: boolean; stepsSentAt: Date | null; openedAt: Date | null; installedAt: Date | null; design: unknown },
  designChangedAt: Date | null,
): InstallStatus {
  if (!person.isActive) return 'waiting';
  if (person.installedAt) {
    // A look of their own doesn't change when the department's does.
    return !person.design && designChangedAt && designChangedAt > person.installedAt ? 'old-design' : 'installed';
  }
  return person.stepsSentAt && !(person.openedAt && person.openedAt > person.stepsSentAt) ? 'invited' : 'not-installed';
}
