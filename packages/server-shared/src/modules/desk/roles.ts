/**
 * The plain words ProDesk uses for what someone may do, worked out from their
 * staff permissions. Pure, so the screens, the emails and the server agree.
 */
import type { DeskApp } from './apps.js';

export interface BrandAccess {
  isOwner: boolean;
  permissions: readonly string[];
}

/** Someone's standing in the whole brand. Only Owner and Admin see billing. */
export type DeskRole = 'Owner' | 'Admin' | 'Member' | 'Guest';
/** Someone's standing inside one app. */
export type AppRole = 'Admin' | 'Editor' | 'Viewer';

const APP_PERMISSIONS: Record<DeskApp, { edit: string; view: string | null }> = {
  addey: { edit: 'links', view: 'linksViewer' },
  sigkitt: { edit: 'signatures', view: null },
};

/** Read-only or "may open the dashboard": holding nothing else makes a Guest. */
const LOOK_ONLY = new Set(['brandDashboard', 'linksViewer', 'reviewsViewer', 'paymentsViewer']);

export function isBrandAdmin({ isOwner, permissions }: BrandAccess): boolean {
  return isOwner || permissions.includes('staffManagement');
}

export function deskRole(access: BrandAccess): DeskRole {
  if (access.isOwner) return 'Owner';
  if (isBrandAdmin(access)) return 'Admin';
  return access.permissions.some((p) => !LOOK_ONLY.has(p)) ? 'Member' : 'Guest';
}

/** Null = they can't open the app at all. */
export function appRole(app: DeskApp, access: BrandAccess): AppRole | null {
  if (access.isOwner) return 'Admin';
  const { edit, view } = APP_PERMISSIONS[app];
  if (access.permissions.includes(edit)) return isBrandAdmin(access) ? 'Admin' : 'Editor';
  return view && access.permissions.includes(view) ? 'Viewer' : null;
}

/** What the "Invite" and "Change access" windows let you pick. */
export interface AccessChoice {
  admin: boolean;
  addey: 'edit' | 'view' | 'none';
  sigkitt: 'edit' | 'none';
}

export function accessChoice(permissions: readonly string[]): AccessChoice {
  const access = { isOwner: false, permissions };
  const addey = appRole('addey', access);
  return {
    admin: isBrandAdmin(access),
    addey: addey === null ? 'none' : addey === 'Viewer' ? 'view' : 'edit',
    sigkitt: appRole('sigkitt', access) ? 'edit' : 'none',
  };
}

/**
 * The permissions for a choice. Everything the windows don't ask about (the
 * earlier tools) is carried over from `current` untouched.
 */
export function permissionsFor(choice: AccessChoice, current: readonly string[]): string[] {
  const decided = ['brandDashboard', 'staffManagement', 'subscriptions', 'links', 'linksViewer', 'signatures'];
  return [
    'brandDashboard',
    ...current.filter((p) => !decided.includes(p)),
    // An admin can also edit the brand profile.
    ...(choice.admin ? ['staffManagement', 'subscriptions'] : []),
    ...(choice.admin && !current.includes('brandGuidelines') ? ['brandGuidelines'] : []),
    ...(choice.addey === 'edit' ? ['links'] : choice.addey === 'view' ? ['linksViewer'] : []),
    ...(choice.sigkitt === 'edit' ? ['signatures'] : []),
  ];
}
