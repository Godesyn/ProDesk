import type { ReactNode } from 'react';
import { Redirect, Route, Switch } from 'wouter';
import { SupportDesk } from '@shared/components/prodesk/support';
import { DESK_FONT } from '@shared/components/prodesk/ui';
import { UnknownRouteRedirect } from '@shared/components/unknown-route-redirect';
import { AnalyticsPage } from './screens/analytics';
import { BillingPage } from './screens/billing';
import { CampaignPage } from './screens/campaign';
import { CampaignsPage } from './screens/campaigns';
import { DepartmentPage } from './screens/department';
import { DepartmentsPage } from './screens/departments';
import { GeneratePage } from './screens/generate';
import { MorePage } from './screens/more';
import { NewSignaturePage } from './screens/new-signature';
import { RemovedPage } from './screens/removed';
import { SavedPage } from './screens/saved';
import { SettingsPage } from './screens/settings';
import { SignaturePage } from './screens/signature';
import { SignaturesPage } from './screens/signatures';
import { TeamPage } from './screens/team';
import { Shell } from './shell';
import { SigkittProvider, useSigkitt } from './sigkitt';

/** The team's screens. People who only have their own signature here go to that. */
const Managers = ({ children }: { children: ReactNode }) => (useSigkitt().manages ? <>{children}</> : <Redirect to="/" replace />);
const forManagers = (screen: ReactNode) => <Managers>{screen}</Managers>;

/** The bill is for the owner and admins. */
const ForPayers = ({ children }: { children: ReactNode }) => (useSigkitt().overview.money ? <>{children}</> : <Redirect to="/" replace />);

/** SigKitt for one brand. Keyed by brand where it's used, so nothing carries over. */
export function SigkittApp({ brand }: { brand: { id: string; name: string } }) {
  return (
    <div style={{ fontFamily: DESK_FONT }}>
      <SigkittProvider brand={brand} removed={(overview) => <RemovedPage brand={brand} overview={overview} />}>
        <Shell>
          <Switch>
            <Route path="/" component={SignaturesPage} />
            <Route path="/new" component={NewSignaturePage} />
            <Route path="/signatures/:id/:section?">{({ id, section }) => <SignaturePage key={id} id={id} section={section} />}</Route>
            <Route path="/generate" component={GeneratePage} />
            <Route path="/departments">{forManagers(<DepartmentsPage />)}</Route>
            <Route path="/departments/:id">{({ id }) => forManagers(<DepartmentPage key={id} id={id} />)}</Route>
            <Route path="/departments/:id/design/:section?">{({ id, section }) => forManagers(<DepartmentPage key={id} id={id} design section={section} />)}</Route>
            <Route path="/team">{forManagers(<TeamPage />)}</Route>
            <Route path="/campaigns">{forManagers(<CampaignsPage />)}</Route>
            <Route path="/campaigns/new">{forManagers(<CampaignPage />)}</Route>
            <Route path="/campaigns/:id">{({ id }) => forManagers(<CampaignPage key={id} id={id} />)}</Route>
            <Route path="/analytics">{forManagers(<AnalyticsPage />)}</Route>
            <Route path="/settings">{forManagers(<SettingsPage />)}</Route>
            <Route path="/settings/saved">{forManagers(<SavedPage />)}</Route>
            <Route path="/billing">
              <ForPayers>
                <BillingPage />
              </ForPayers>
            </Route>
            <Route path="/support/:id?">{({ id }) => <SupportDesk app="sigkitt" ticketId={id} />}</Route>
            <Route path="/more" component={MorePage} />
            {/* Where screens lived before, in bookmarks and old emails. */}
            <Route path="/brands">{() => <Redirect to="/departments" replace />}</Route>
            <Route path="/app">{() => <Redirect to="/" replace />}</Route>
            <Route path="/app/brands">{() => <Redirect to="/departments" replace />}</Route>
            <Route path="/app/:page">{({ page }) => <Redirect to={`/${page}`} replace />}</Route>
            <Route component={UnknownRouteRedirect} />
          </Switch>
        </Shell>
      </SigkittProvider>
    </div>
  );
}
