import { Suspense, useCallback, useState, type ComponentType } from 'react';
import { Redirect, Route, Switch, useLocation } from 'wouter';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DeskApp } from '@server/modules/desk/apps';
import { useCurrentUser } from '../../auth/auth-context';
import { DeskLoading } from '../../auth/desk/layout';
import { PendingInvitePrompt } from '../../auth/pending-invite-prompt';
import { useAutoSelectContext } from '../../auth/use-auto-select-context';
import { useEnsureBrandContext } from '../../auth/use-ensure-brand-context';
import { useInviteRedemption } from '../../auth/use-invite-redemption';
import { useSubdomainRedirect } from '../../auth/use-subdomain-redirect';
import { BetaProgram } from '../../beta/beta-program';
import { OnboardingLayout } from '../../components/layout/onboarding-layout';
import { useActiveContext } from '../../hooks/use-active-context';
import { useRefreshFromSuite, useTellSuiteWhere } from '../../lib/embed';
import { useTRPC } from '../../lib/trpc';
import { AuthConfirmPage } from '../auth-confirm';
import { AuthHandoffPage } from '../auth-handoff';
import { InvoicesPage } from '../invoices';
import { ProfilePage } from '../profile';
import { StaffPage } from '../staff';
import { DeskLoginPage } from './desk-login';
import { DeskForgotPage, DeskMovedAccountPage, DeskResetPage } from './desk-reset';
import { DeskSetup } from './desk-setup';
import { DeskSignupPage } from './desk-signup';
import { DeskVerifyPage } from './desk-verify';

interface Props {
  app: DeskApp;
  /** Any of these opens the app for a teammate. Owners need none. Keep it outside the component. */
  permissions: string[];
  /** The public page. Lazy, like `work`: visitors don't download the app, and people at work don't download the page. */
  landing: ComponentType;
  /** The app itself, for one brand. */
  work: ComponentType<{ brand: { id: string; name: string } }>;
}

/** A ProDesk app's own website. Getting in works as it does all over ProDesk. */
export function AppSite(props: Props) {
  const { permissions, landing: Landing } = props;
  const { isLoading, sessionLoading, isAuthenticated, data: user } = useCurrentUser();
  const [location] = useLocation();

  const joining = useInviteRedemption();
  useAutoSelectContext();
  useEnsureBrandContext({ appPermissions: permissions });
  const redirecting = useSubdomainRedirect();

  // Links from emails work signed in or out.
  if (location === '/auth/confirm') return <AuthConfirmPage />;
  if (location === '/auth/handoff') return <AuthHandoffPage />;
  if (location === '/auth/action') return <DeskResetPage />;
  if (location === '/auth/reset-otp') return <DeskMovedAccountPage />;
  if (location === '/forgot-password') return <DeskForgotPage />;

  if (sessionLoading || (isAuthenticated && (isLoading || !user))) return <DeskLoading />;
  if (joining) return <DeskLoading label="Joining your team" />;
  if (redirecting) return <DeskLoading label="Taking you to your workspace" />;

  if (!isAuthenticated) {
    return (
      <Switch>
        <Route path="/">
          <Suspense fallback={<DeskLoading />}>
            <Landing />
          </Suspense>
        </Route>
        <Route path="/login" component={DeskLoginPage} />
        <Route path="/signup" component={DeskSignupPage} />
        {/* A page inside the app: sign in first. */}
        <Route>{() => <Redirect to={`/login${window.location.search}`} replace />}</Route>
      </Switch>
    );
  }
  if (!user?.isEmailVerified) return <DeskVerifyPage />;

  // Account screens every ProDesk site has.
  const account = { '/profile': ProfilePage, '/staff': StaffPage, '/invoices': InvoicesPage }[location];
  if (account) {
    const Page = account;
    return (
      <OnboardingLayout>
        <Page />
      </OnboardingLayout>
    );
  }

  return (
    <>
      <Switch>
        <Route path="/login">{() => <Redirect to="/" replace />}</Route>
        <Route path="/signup">{() => <Redirect to="/" replace />}</Route>
        <Route>
          <Workspace {...props} />
        </Route>
      </Switch>
      <PendingInvitePrompt relevantPermissions={permissions} />
      <BetaProgram />
    </>
  );
}

/** The brand's app, or naming a first brand for someone who has none. */
function Workspace({ app, permissions, work: Work }: Props) {
  const trpc = useTRPC();
  const { brandId, activeBrand, loading } = useActiveContext({ appPermissions: permissions });
  const { data: user } = useCurrentUser();
  const [location] = useLocation();
  useTellSuiteWhere(location);
  const qc = useQueryClient();
  useRefreshFromSuite(useCallback(() => void qc.invalidateQueries(), [qc]));
  const addApp = useMutation(trpc.desk.addApp.mutationOptions());
  // Naming a brand makes it straight away, with one more screen to show after.
  const [settingUp, setSettingUp] = useState(false);

  if (settingUp || !user?.role || (!loading && !brandId)) {
    return (
      <DeskSetup
        onBrandCreated={() => setSettingUp(true)}
        onDone={() => {
          setSettingUp(false);
          // So it's there when they open ProDesk itself.
          if (brandId) addApp.mutate({ brandId, app });
        }}
      />
    );
  }
  if (!brandId || !activeBrand) return <DeskLoading />;
  return (
    <Suspense fallback={<DeskLoading />}>
      <Work key={brandId} brand={{ id: brandId, name: activeBrand.businessName }} />
    </Suspense>
  );
}
