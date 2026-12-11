import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { getCurrentAccessToken, getDashboardSession, login, logout, refresh, registerAuthSessionLifecycleHandlers, type AccessSession, type DashboardOrganizationOption, type DashboardSession } from "./auth/api";
import { clearSelectedOrganizationId, loginErrorMessage, readSelectedOrganizationId, rememberSelectedOrganizationId, resolveInitialSession, resolveSessionError, resolveSessionResponse, type InitialSessionResolution, type SessionStorageLike } from "./auth/session";
import { Dashboard } from "./components/Dashboard";
import { DashboardToaster } from "./components/DashboardToast";
import { Login } from "./components/Login";
import { OrganizationSelector } from "./components/OrganizationSelector";
import { DashboardEmailConfirmation } from "./components/DashboardEmailConfirmation";
import { MagicLinkAccess } from "./components/MagicLinkAccess";
import { FirstAccessActivation } from "./components/FirstAccessActivation";
import { AgentCampoCalendarConnect } from "./components/AgentCampoCalendarConnect";
import { BrandLoadingScreen } from "./components/BrandLoadingScreen";
import type { OAuthCallbackResult } from "./calendar/oauth-callback";
import { showInitialBrandLoader } from "./dashboard/loading-presentation";
import { dashboardDataCache } from "./dashboard/cache";
import { showDashboardToast } from "./dashboard/toasts";
import { dashboardEmailConfirmationToken } from "./dashboard/team-email-confirmation";
import { invalidateAfterTeamMemberMutation } from "./dashboard/events";

type AuthState =
  | { status: "loading" }
  | { status: "unauthenticated"; error?: string }
  | { status: "authenticating"; error?: string }
  | { status: "authenticated"; accessToken: string; session: DashboardSession }
  | { status: "organization-selection"; accessToken: string; organizations: DashboardOrganizationOption[]; error?: string }
  | { status: "organization-selection-unavailable" }
  | { status: "error" };

const SESSION_LOAD_ERROR = "Não foi possível carregar sua sessão.";
const ORGANIZATION_SELECTION_ERROR = "Não foi possível carregar as organizações disponíveis.";

function sessionState(accessToken: string, session: DashboardSession): AuthState {
  const result = resolveSessionResponse(session);
  if (result.kind === "organization-selection") {
    return { status: "organization-selection", accessToken, organizations: result.organizations };
  }
  if (result.kind === "authenticated") {
    return { status: "authenticated", accessToken, session: result.session };
  }
  return { status: "error" };
}

function initialSessionState(result: InitialSessionResolution): AuthState {
  if (result.kind === "authenticated") {
    return { status: "authenticated", accessToken: getCurrentAccessToken() ?? result.accessToken, session: result.session };
  }
  if (result.kind === "organization-selection") {
    return { status: "organization-selection", accessToken: getCurrentAccessToken() ?? result.accessToken, organizations: result.organizations };
  }
  if (result.kind === "organization-selection-unavailable") {
    return { status: "organization-selection-unavailable" };
  }
  if (result.kind === "unauthenticated") {
    return { status: "unauthenticated" };
  }
  return { status: "error" };
}

function browserSessionStorage(): SessionStorageLike | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

async function loadDashboardSession(accessToken: string) {
  const storage = browserSessionStorage();
  const selectedOrganizationId = readSelectedOrganizationId(storage);
  return getDashboardSession(accessToken, selectedOrganizationId);
}

export default function App({
  initialMagicLinkToken = null,
  initialCalendarConnectTicket = null,
  initialAgentCampoOAuthCallback,
}: {
  initialMagicLinkToken?: string | null;
  initialCalendarConnectTicket?: string | null;
  initialAgentCampoOAuthCallback?: OAuthCallbackResult;
} = {}) {
  const [authState, setAuthState] = useState<AuthState>({ status: "loading" });
  const authStateRef = useRef(authState);
  authStateRef.current = authState;
  const [initialDashboardPending, setInitialDashboardPending] = useState(false);
  const [confirmedEmailToken, setConfirmedEmailToken] = useState<string | null>(null);
  const restorePromiseRef = useRef<Promise<InitialSessionResolution> | null>(null);
  const authContextGenerationRef = useRef(0);
  const markInitialDashboardReady = useCallback(() => setInitialDashboardPending(false), []);
  const refreshSelectedDashboardSession = useCallback(async () => {
    const current = authStateRef.current;
    if (current.status !== "authenticated") throw new Error("A sessão não está autenticada.");
    const selectedOrganizationId = current.session.organization.id;
    const next = await getDashboardSession(current.accessToken, selectedOrganizationId);
    if (next.organization.id !== selectedOrganizationId) throw new Error("A sessão retornou outra organização.");
    setAuthState((state) => state.status === "authenticated" && state.session.organization.id === selectedOrganizationId
      ? sessionState(getCurrentAccessToken() ?? state.accessToken, next)
      : state);
    return next;
  }, []);

  useEffect(() => registerAuthSessionLifecycleHandlers({
    onAccessTokenRefreshed: ({ accessToken }) => setAuthState((current) => {
      if (current.status === "authenticated" || current.status === "organization-selection") return { ...current, accessToken };
      return current;
    }),
    onSessionExpired: () => {
      dashboardDataCache.clear();
      setInitialDashboardPending(false);
      clearSelectedOrganizationId(browserSessionStorage());
      setAuthState({ status: "unauthenticated" });
    },
  }), []);

  useEffect(() => {
    let cancelled = false;
    const generation = authContextGenerationRef.current;

    restorePromiseRef.current ??= resolveInitialSession(refresh, loadDashboardSession);
    void restorePromiseRef.current
      .then((result) => {
        if (!cancelled && authContextGenerationRef.current === generation) {
          setInitialDashboardPending(result.kind === "authenticated");
          setAuthState(initialSessionState(result));
        }
      })
      .catch(() => {
        if (!cancelled && authContextGenerationRef.current === generation) {
          setInitialDashboardPending(false);
          setAuthState({ status: "error" });
        }
      });
    return () => { cancelled = true; };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    dashboardDataCache.clear();
    setInitialDashboardPending(false);
    setAuthState({ status: "authenticating" });
    let accessToken = "";
    try {
      const access = await login(email, password);
      accessToken = access.accessToken;
      const session = await loadDashboardSession(accessToken);
      setAuthState(sessionState(getCurrentAccessToken() ?? accessToken, session));
    } catch (error) {
      const result = resolveSessionError(error);
      if (result.kind === "organization-selection") {
        setAuthState({ status: "organization-selection", accessToken, organizations: result.organizations });
        return;
      }
      if (result.kind === "organization-selection-unavailable") {
        setAuthState({ status: "organization-selection-unavailable" });
        return;
      }
      setAuthState({ status: "unauthenticated", error: loginErrorMessage(error) });
    }
  };

  const handleOrganizationSelect = async (organizationId: string) => {
    if (authState.status !== "organization-selection" || !authState.accessToken) return;
    setAuthState({ ...authState, error: undefined });
    try {
      const session = await getDashboardSession(authState.accessToken, organizationId);
      rememberSelectedOrganizationId(browserSessionStorage(), organizationId);
      setAuthState(sessionState(getCurrentAccessToken() ?? authState.accessToken, session));
    } catch (error) {
      const result = resolveSessionError(error);
      if (result.kind === "unauthenticated") setAuthState({ status: "unauthenticated", error: SESSION_LOAD_ERROR });
      else setAuthState({ ...authState, error: SESSION_LOAD_ERROR });
    }
  };

  const handleLogout = async (keepAccessRoute = false) => {
    dashboardDataCache.clear();
    setInitialDashboardPending(false);
    if (authState.status === "authenticated" || authState.status === "organization-selection") {
      if (authState.accessToken) await logout(authState.accessToken).catch(() => undefined);
    }
    if (!keepAccessRoute) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("deal");
        url.searchParams.delete("tab");
        window.history.replaceState({}, "", url.pathname);
      } catch {
        // Keep the logout usable in non-browser test environments.
      }
    }
    clearSelectedOrganizationId(browserSessionStorage());
    setAuthState({ status: "unauthenticated" });
  };

  const handleMagicLinkAuthenticated = async (access: AccessSession) => {
    authContextGenerationRef.current += 1;
    dashboardDataCache.clear();
    clearSelectedOrganizationId(browserSessionStorage());
    setInitialDashboardPending(false);
    try {
      const session = await getDashboardSession(access.accessToken);
      window.history.replaceState({}, "", "/");
      setAuthState(sessionState(getCurrentAccessToken() ?? access.accessToken, session));
    } catch (error) {
      const result = resolveSessionError(error);
      window.history.replaceState({}, "", "/");
      if (result.kind === "organization-selection") {
        setAuthState({ status: "organization-selection", accessToken: access.accessToken, organizations: result.organizations });
      } else if (result.kind === "organization-selection-unavailable") {
        setAuthState({ status: "organization-selection-unavailable" });
      } else if (result.kind === "unauthenticated") {
        setAuthState({ status: "unauthenticated", error: SESSION_LOAD_ERROR });
      } else {
        setAuthState({ status: "error" });
      }
      throw error;
    }
  };

  const handleMagicLinkSignOut = async () => {
    await handleLogout(true);
    return true;
  };

  const emailConfirmationToken = typeof window === "undefined"
    ? null
    : dashboardEmailConfirmationToken(window.location.pathname, window.location.search);
  const handleEmailConfirmed = () => {
    if (emailConfirmationToken) {
      setConfirmedEmailToken(emailConfirmationToken);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("token");
        window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // Keep confirmation successful in non-browser test environments.
      }
    }
    showDashboardToast({ kind: "success", title: "E-mail atualizado", message: "Seu novo e-mail foi confirmado." });
    if (authState.status === "authenticated") {
      const current = authState;
      invalidateAfterTeamMemberMutation(current.session.organization.id);
      void getDashboardSession(current.accessToken, current.session.organization.id)
        .then((session) => setAuthState(sessionState(getCurrentAccessToken() ?? current.accessToken, session)))
        .catch(() => undefined);
    }
  };

  let page: ReactNode = null;
  const isMagicLinkRoute = typeof window !== "undefined" && window.location.pathname === "/acesso";
  const isFirstAccessRoute = typeof window !== "undefined" && window.location.pathname === "/ativar-conta";
  const isCalendarConnectRoute = typeof window !== "undefined" && window.location.pathname === "/calendar/connect";
  const hasAccessSession = authState.status === "authenticated" || authState.status === "organization-selection";
  if (isFirstAccessRoute) {
    page = <FirstAccessActivation
      initialToken={initialMagicLinkToken}
      onAuthenticated={handleMagicLinkAuthenticated}
      hasCurrentSession={hasAccessSession}
      onSignOutCurrentSession={handleMagicLinkSignOut}
    />;
  } else if (isMagicLinkRoute) {
    page = <MagicLinkAccess
      initialToken={initialMagicLinkToken}
      onAuthenticated={handleMagicLinkAuthenticated}
      hasCurrentSession={hasAccessSession}
      onSignOutCurrentSession={handleMagicLinkSignOut}
    />;
  } else if (isCalendarConnectRoute && !initialCalendarConnectTicket) {
    page = <AgentCampoCalendarConnect ticket={null} />;
  } else if (isCalendarConnectRoute && authState.status === "authenticated") {
    const chooseAnotherOrganization = () => {
      const organizations = authState.session.availableOrganizations;
      if (organizations.length > 1) {
        setAuthState({ status: "organization-selection", accessToken: authState.accessToken, organizations });
      }
    };
    page = <AgentCampoCalendarConnect
      ticket={initialCalendarConnectTicket}
      accessToken={authState.accessToken}
      organizationId={authState.session.organization.id}
      organizations={authState.session.availableOrganizations}
      onChooseOrganization={chooseAnotherOrganization}
      onSwitchAccount={() => void handleLogout(true)}
    />;
  } else if (authState.status === "authenticated" && emailConfirmationToken && emailConfirmationToken !== confirmedEmailToken) {
    page = <DashboardEmailConfirmation accessToken={authState.accessToken} organizationId={authState.session.organization.id} token={emailConfirmationToken} onConfirmed={handleEmailConfirmed} />;
  } else if (authState.status === "authenticated") {
    page = (
      <div key={authState.session.organization.id} className="h-full min-h-0">
        <Dashboard accessToken={authState.accessToken} session={authState.session} onLogout={handleLogout} onRefreshSession={refreshSelectedDashboardSession} onInitialDashboardDataReady={markInitialDashboardReady} initialAgentCampoOAuthCallback={initialAgentCampoOAuthCallback} />
      </div>
    );
  } else if (authState.status === "organization-selection" && authState.accessToken) {
    page = <OrganizationSelector organizations={authState.organizations} error={authState.error} onSelect={handleOrganizationSelect} />;
  } else if (authState.status === "organization-selection-unavailable") {
    page = (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
          <h1 className="text-xl font-bold text-slate-900">Organização não selecionada</h1>
          <p className="mt-2 text-sm text-slate-500">{ORGANIZATION_SELECTION_ERROR}</p>
          <button type="button" onClick={() => setAuthState({ status: "unauthenticated" })} className="mt-6 rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-semibold text-white">Voltar ao login</button>
        </div>
      </div>
    );
  } else if (authState.status === "error") {
    page = (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-2xl">
          <h1 className="text-xl font-bold text-slate-900">Sessão indisponível</h1>
          <p className="mt-2 text-sm text-slate-500">{SESSION_LOAD_ERROR}</p>
          <button type="button" onClick={() => setAuthState({ status: "unauthenticated" })} className="mt-6 rounded-xl bg-[#00a83e] px-5 py-2.5 text-sm font-semibold text-white">Voltar ao login</button>
        </div>
      </div>
    );
  } else if (authState.status !== "loading") {
    page = <Login onLogin={handleLogin} isSubmitting={authState.status === "authenticating"} error={authState.error} />;
  }

  const loaderSession = authState.status === "loading"
    ? "loading"
    : authState.status === "authenticated" ? "authenticated" : "terminal";
  const showLoader = !isMagicLinkRoute && !isFirstAccessRoute && showInitialBrandLoader({ session: loaderSession, awaitingInitialData: !isCalendarConnectRoute && initialDashboardPending });

  return (
    <div className={authState.status === "authenticated" ? "relative h-dvh overflow-hidden" : "relative min-h-screen"}>
      <div
        aria-hidden={showLoader || undefined}
        inert={showLoader || undefined}
        className={authState.status === "authenticated" ? "h-full min-h-0" : undefined}
      >
        {page}
      </div>
      <AnimatePresence initial={false}>
        {showLoader && <BrandLoadingScreen key="initial-dashboard-loader" />}
      </AnimatePresence>
      <DashboardToaster />
    </div>
  );
}
