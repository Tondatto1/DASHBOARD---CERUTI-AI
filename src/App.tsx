import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { getDashboardSession, login, logout, refresh, type DashboardOrganizationOption, type DashboardSession } from "./auth/api";
import { clearSelectedOrganizationId, loginErrorMessage, readSelectedOrganizationId, rememberSelectedOrganizationId, resolveInitialSession, resolveSessionError, resolveSessionResponse, type InitialSessionResolution, type SessionStorageLike } from "./auth/session";
import { Dashboard } from "./components/Dashboard";
import { Login } from "./components/Login";
import { OrganizationSelector } from "./components/OrganizationSelector";
import { BrandLoadingScreen } from "./components/BrandLoadingScreen";
import { showInitialBrandLoader } from "./dashboard/loading-presentation";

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
    return { status: "authenticated", accessToken: result.accessToken, session: result.session };
  }
  if (result.kind === "organization-selection") {
    return { status: "organization-selection", accessToken: result.accessToken, organizations: result.organizations };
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

export default function App() {
  const [authState, setAuthState] = useState<AuthState>({ status: "loading" });
  const [initialDashboardPending, setInitialDashboardPending] = useState(false);
  const restorePromiseRef = useRef<Promise<InitialSessionResolution> | null>(null);
  const markInitialDashboardReady = useCallback(() => setInitialDashboardPending(false), []);

  useEffect(() => {
    let cancelled = false;

    restorePromiseRef.current ??= resolveInitialSession(refresh, loadDashboardSession);
    void restorePromiseRef.current
      .then((result) => {
        if (!cancelled) {
          setInitialDashboardPending(result.kind === "authenticated");
          setAuthState(initialSessionState(result));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInitialDashboardPending(false);
          setAuthState({ status: "error" });
        }
      });
    return () => { cancelled = true; };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    setInitialDashboardPending(false);
    setAuthState({ status: "authenticating" });
    let accessToken = "";
    try {
      const access = await login(email, password);
      accessToken = access.accessToken;
      const session = await loadDashboardSession(accessToken);
      setAuthState(sessionState(accessToken, session));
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
      setAuthState(sessionState(authState.accessToken, session));
    } catch (error) {
      const result = resolveSessionError(error);
      if (result.kind === "unauthenticated") setAuthState({ status: "unauthenticated", error: SESSION_LOAD_ERROR });
      else setAuthState({ ...authState, error: SESSION_LOAD_ERROR });
    }
  };

  const handleLogout = async () => {
    setInitialDashboardPending(false);
    if (authState.status === "authenticated" || authState.status === "organization-selection") {
      if (authState.accessToken) await logout(authState.accessToken).catch(() => undefined);
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("deal");
      url.searchParams.delete("tab");
      window.history.replaceState({}, "", url.pathname);
    } catch {
      // Keep the logout usable in non-browser test environments.
    }
    clearSelectedOrganizationId(browserSessionStorage());
    setAuthState({ status: "unauthenticated" });
  };

  let page: ReactNode = null;
  if (authState.status === "authenticated") {
    page = <Dashboard accessToken={authState.accessToken} session={authState.session} onLogout={handleLogout} onInitialDashboardDataReady={markInitialDashboardReady} />;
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
  const showLoader = showInitialBrandLoader({ session: loaderSession, awaitingInitialData: initialDashboardPending });

  return (
    <div className="relative min-h-screen">
      <div aria-hidden={showLoader || undefined} inert={showLoader || undefined}>{page}</div>
      <AnimatePresence initial={false}>
        {showLoader && <BrandLoadingScreen key="initial-dashboard-loader" />}
      </AnimatePresence>
    </div>
  );
}
