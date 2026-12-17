import { Suspense, lazy } from 'react';
import { Route, Switch } from 'wouter';
import { DeskLoading } from '@shared/auth/desk/layout';
import { AppSite } from '@shared/pages/desk/app-site';
import { SIGNATURES_BRAND_PERMISSIONS } from './app/use-context';

const SigkittLanding = lazy(() => import('./marketing/landing').then((m) => ({ default: m.SigkittLanding })));
const SigkittApp = lazy(() => import('./app/SigkittApp').then((m) => ({ default: m.SigkittApp })));
const PersonPage = lazy(() => import('./public/person-page').then((m) => ({ default: m.PersonPage })));
const TeamPageById = lazy(() => import('./public/team-page').then((m) => ({ default: m.TeamPageById })));
const TeamPageBySlug = lazy(() => import('./public/team-page').then((m) => ({ default: m.TeamPageBySlug })));

/**
 * SigKitt: email signatures for a whole team. Install links and team pages open
 * for anyone who has them, signed in or not. `/team` on its own is the app's.
 */
export function App() {
  return (
    <Suspense fallback={<DeskLoading />}>
      <Switch>
        <Route path="/install/:key">{({ key }) => <PersonPage installKey={key} />}</Route>
        <Route path="/team/:brand/:department">{({ brand, department }) => <TeamPageBySlug brand={brand} department={department} />}</Route>
        <Route path="/team/:brand">{({ brand }) => <TeamPageBySlug brand={brand} />}</Route>
        {/* The address these pages had before. */}
        <Route path="/share/:id">{({ id }) => <TeamPageById id={id} />}</Route>
        <Route>
          <AppSite app="sigkitt" permissions={SIGNATURES_BRAND_PERMISSIONS} landing={SigkittLanding} work={SigkittApp} />
        </Route>
      </Switch>
    </Suspense>
  );
}
