import { describe, expect, it } from 'vitest';
import { accessChoice, appRole, deskRole, permissionsFor } from './roles.js';

const staff = (...permissions: string[]) => ({ isOwner: false, permissions });

describe('roles in plain words', () => {
  it('names someone’s place in the brand', () => {
    expect(deskRole({ isOwner: true, permissions: [] })).toBe('Owner');
    expect(deskRole(staff('staffManagement'))).toBe('Admin');
    expect(deskRole(staff('brandDashboard', 'links'))).toBe('Member');
    expect(deskRole(staff('brandDashboard', 'linksViewer'))).toBe('Guest');
  });

  it('does not open an app to an admin who was not given it', () => {
    expect(appRole('addey', staff('staffManagement'))).toBeNull();
    expect(appRole('addey', staff('staffManagement', 'links'))).toBe('Admin');
    expect(appRole('addey', staff('linksViewer'))).toBe('Viewer');
  });

  it('turns a choice into permissions and back, keeping what it did not ask about', () => {
    const choice = { admin: true, addey: 'view', sigkitt: 'edit' } as const;
    const saved = permissionsFor(choice, ['brandDashboard', 'links', 'documents']);
    expect(accessChoice(saved)).toEqual(choice);
    expect(saved).toContain('documents');
    expect(new Set(saved).size).toBe(saved.length);
  });

  it('takes billing and team away with the admin role', () => {
    const admin = permissionsFor({ admin: true, addey: 'edit', sigkitt: 'none' }, []);
    const member = permissionsFor({ admin: false, addey: 'edit', sigkitt: 'none' }, admin);
    expect(member).not.toContain('staffManagement');
    expect(member).not.toContain('subscriptions');
  });
});
