/** The "Get set up" list on the ProDesk home. Pure. */
import type { DeskApp } from './apps.js';

export type SetupStepId = 'brand' | 'first-app' | 'addey' | 'sigkitt' | 'first-code' | 'go-live' | 'people' | 'team';

export interface SetupStep {
  id: SetupStepId;
  done: boolean;
}

export interface SetupFacts {
  apps: readonly DeskApp[];
  totalCodes: number;
  everLive: boolean;
  people: number;
  hasTeam: boolean;
}

/** Only the steps that apply: an app's own steps appear once the app is added. */
export function setupSteps({ apps, totalCodes, everLive, people, hasTeam }: SetupFacts): SetupStep[] {
  const addey = apps.includes('addey');
  const sigkitt = apps.includes('sigkitt');
  return [
    { id: 'brand', done: true },
    ...(apps.length === 0 ? [{ id: 'first-app' as const, done: false }] : []),
    ...(addey ? [{ id: 'addey' as const, done: true }] : []),
    ...(sigkitt ? [{ id: 'sigkitt' as const, done: true }] : []),
    ...(addey
      ? [
          { id: 'first-code' as const, done: totalCodes > 0 },
          { id: 'go-live' as const, done: everLive },
        ]
      : []),
    ...(sigkitt ? [{ id: 'people' as const, done: people > 0 }] : []),
    { id: 'team', done: hasTeam },
  ];
}
