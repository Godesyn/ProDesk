import type { ReactNode } from 'react';
import { Redirect, Route, Switch } from 'wouter';
import { SupportDesk } from '@shared/components/prodesk/support';
import { UnknownRouteRedirect } from '@shared/components/unknown-route-redirect';
import { AddeyProvider, useAddey } from './addey';
import { firstCode } from './first-code';
import { Shell } from './shell';
import { DeleteCodeProvider } from './parts/delete-code';
import { GoLiveProvider } from './parts/go-live';
import { AnalyticsPage } from './screens/analytics';
import { BillingPage } from './screens/billing';
import { BulkPage } from './screens/bulk';
import { CampaignDetailPage } from './screens/campaign-detail';
import { CampaignsPage } from './screens/campaigns';
import { DraftsPage } from './screens/drafts';
import { EditSchedulePage } from './screens/edit-schedule';
import { LinkDetailPage } from './screens/link-detail';
import { LinksPage } from './screens/links';
import { MorePage } from './screens/more';
import { NewCampaignPage } from './screens/new-campaign';
import { NewLinkPage } from './screens/new-link';
import { SettingsPage } from './screens/settings';

/** Screens that change things. Viewers who follow a link to one go to what they can see instead. */
const forEditors = (screen: ReactNode, otherwise = '/') => <Editors otherwise={otherwise}>{screen}</Editors>;
const Editors = ({ otherwise, children }: { otherwise: string; children: ReactNode }) =>
  useAddey().canEdit ? <>{children}</> : <Redirect to={otherwise} replace />;

/** The bill is for the owner and admins. */
const ForAdmins = ({ children }: { children: ReactNode }) => (useAddey().seesMoney ? <>{children}</> : <Redirect to="/" replace />);

/** Your links, unless a code made on the public page is waiting to be saved. */
const Home = () => (useAddey().canEdit && firstCode() ? <Redirect to="/new" replace /> : <LinksPage />);

/** Addey for one brand. Keyed by brand where it's used, so nothing carries over. */
export function AddeyApp({ brand }: { brand: { id: string; name: string } }) {
  return (
    <AddeyProvider brand={brand}>
      <GoLiveProvider>
        <DeleteCodeProvider>
          <Shell>
            <Switch>
              <Route path="/" component={Home} />
              <Route path="/new">{forEditors(<NewLinkPage />)}</Route>
              <Route path="/links/:id">{({ id }) => <LinkDetailPage key={id} id={id} />}</Route>
              <Route path="/campaigns" component={CampaignsPage} />
              <Route path="/campaigns/new">{forEditors(<NewCampaignPage />)}</Route>
              <Route path="/campaigns/:id">{({ id }) => <CampaignDetailPage key={id} id={id} />}</Route>
              <Route path="/campaigns/:id/schedule">{({ id }) => forEditors(<EditSchedulePage key={id} id={id} />, `/campaigns/${id}`)}</Route>
              <Route path="/bulk">{forEditors(<BulkPage />)}</Route>
              <Route path="/drafts">{forEditors(<DraftsPage />)}</Route>
              <Route path="/analytics" component={AnalyticsPage} />
              <Route path="/settings/:tab?">{({ tab }) => <SettingsPage tab={tab} />}</Route>
              <Route path="/billing">
                <ForAdmins>
                  <BillingPage />
                </ForAdmins>
              </Route>
              <Route path="/support/:id?">{({ id }) => <SupportDesk app="addey" ticketId={id} />}</Route>
              <Route path="/more" component={MorePage} />
              {/* Where links lived before, in bookmarks and old emails. */}
              <Route path="/l/:id">{({ id }) => <Redirect to={`/links/${id}`} replace />}</Route>
              <Route component={UnknownRouteRedirect} />
            </Switch>
          </Shell>
        </DeleteCodeProvider>
      </GoLiveProvider>
    </AddeyProvider>
  );
}
