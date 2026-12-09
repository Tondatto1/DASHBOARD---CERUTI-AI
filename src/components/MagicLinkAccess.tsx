import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, LoaderCircle, LockKeyhole, LogOut } from "lucide-react";
import { ApiError, consumeDashboardMagicLink, type AccessSession } from "../auth/api";
import GradientWaves from "./GradientWaves";

type ViewState = "waiting" | "validating" | "authorized" | "unavailable" | "rate-limited" | "conflict" | "temporary-error";

function retryAfterDeadline(value: string | null) {
  if (!value) return Date.now() + 60_000;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Date.now() + seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? date : Date.now() + 60_000;
}

function errorState(error: unknown): { state: ViewState; keepToken: boolean; message?: string; retryAt?: number } {
  if (error instanceof ApiError && error.code === "MAGIC_LINK_SESSION_CONFLICT") {
    return { state: "conflict", keepToken: true, message: "Você já está conectado a outra conta. Saia dessa conta para continuar com o link recebido." };
  }
  if (error instanceof ApiError && error.status === 429) {
    return { state: "rate-limited", keepToken: true, message: "Muitas tentativas em sequência. Aguarde antes de continuar.", retryAt: retryAfterDeadline(error.retryAfter) };
  }
  if (error instanceof ApiError && (error.code === "MAGIC_LINK_INVALID" || error.status === 401)) {
    return { state: "unavailable", keepToken: false, message: "Este link não está mais disponível. Solicite um novo link de acesso pelo Agent Ceruti." };
  }
  return { state: "temporary-error", keepToken: false, message: "Não foi possível confirmar o acesso. Por segurança, solicite um novo link pelo Agent Ceruti." };
}

export function MagicLinkAccess({
  initialToken,
  onAuthenticated,
  hasCurrentSession,
  onSignOutCurrentSession,
}: {
  initialToken: string | null;
  onAuthenticated: (session: AccessSession) => Promise<void>;
  hasCurrentSession: boolean;
  onSignOutCurrentSession: () => Promise<boolean>;
}) {
  const [token, setToken] = useState(initialToken);
  const [state, setState] = useState<ViewState>(initialToken ? "waiting" : "unavailable");
  const [message, setMessage] = useState(initialToken ? "" : "Este link não está mais disponível. Solicite um novo link de acesso pelo Agent Ceruti.");
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (state !== "rate-limited" || retryAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt, state]);

  const submit = async () => {
    if (!token || state === "validating" || (retryAt !== null && Date.now() < retryAt)) return;
    setState("validating");
    setMessage("");
    setRetryAt(null);
    try {
      const session = await consumeDashboardMagicLink(token);
      setToken(null);
      await onAuthenticated(session);
      setState("authorized");
      setMessage("Acesso autorizado. Se houver mais de uma organização, selecione-a para continuar.");
    } catch (error) {
      const result = errorState(error);
      setState(result.state);
      setMessage(result.message ?? "Não foi possível validar este link.");
      if (result.keepToken) setToken(token);
      else setToken(null);
      setRetryAt(result.retryAt ?? null);
    }
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const signedOut = await onSignOutCurrentSession();
      if (signedOut && token) {
        setState("waiting");
        setMessage("Agora você pode continuar com o link recebido.");
      }
    } finally {
      setSigningOut(false);
    }
  };

  const waitingForRateLimit = retryAt !== null && now < retryAt;
  const secondsRemaining = waitingForRateLimit ? Math.max(1, Math.ceil((retryAt - now) / 1000)) : 0;
  const icon = state === "validating" ? <LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" />
    : state === "authorized" ? <CheckCircle2 className="h-5 w-5" />
      : state === "rate-limited" ? <Clock3 className="h-5 w-5" />
        : state === "waiting" ? <LockKeyhole className="h-5 w-5" />
          : <AlertCircle className="h-5 w-5" />;

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-[#03170d] to-slate-950 px-4 py-10 text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <GradientWaves horizonColor="#022013" waveColor="#00a83e" crestColor="#d1fae5" speed={0.35} amplitude={2.5} waveScale={0.6} waveRatio={0.9} swell={35} turbulence={20} tilt={1.11} zoom={1.0} height={5.5} fogDepth={15} detail="medium" brightness={1.0} opacity={1.0} mouseInteraction={false} grain parallaxStrength={0.5} grainIntensity={0.04} />
      </div>
      <section aria-labelledby="magic-link-title" className="relative z-10 w-full max-w-lg rounded-3xl border border-emerald-400/30 bg-white/95 p-7 shadow-2xl shadow-black/35 ring-1 ring-white/25 backdrop-blur-xl sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00875a]">{icon}</div>
        <h1 id="magic-link-title" className="mt-6 text-center text-2xl font-bold tracking-tight sm:text-3xl">Acesse seu Dashboard</h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-slate-600 sm:text-base">
          Você recebeu um link seguro de acesso pelo Agent Ceruti. Clique em Continuar para entrar na sua conta.
        </p>
        {message && <p role="status" aria-live="polite" className={`mt-6 rounded-xl px-4 py-3 text-sm leading-5 ${state === "conflict" || state === "unavailable" || state === "temporary-error" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>{message}</p>}
        {state === "rate-limited" && waitingForRateLimit && <p className="mt-3 text-center text-sm text-slate-500">Você poderá tentar novamente em {secondsRemaining}s.</p>}
        {state === "authorized" && <div className="mt-6 text-center text-sm font-medium text-emerald-800">Sessão estabelecida pelo fluxo seguro do Dashboard.</div>}
        <div className="mt-7 grid gap-3">
          {token && state !== "authorized" && <button type="button" onClick={() => void submit()} disabled={state === "validating" || waitingForRateLimit || (state === "conflict" && hasCurrentSession)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
            {state === "validating" ? "Validando acesso…" : "Continuar"}{state !== "validating" && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
          </button>}
          {state === "conflict" && hasCurrentSession && <button type="button" onClick={() => void signOut()} disabled={signingOut} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60">
            <LogOut aria-hidden="true" className="h-4 w-4" />{signingOut ? "Saindo da conta…" : "Sair da conta atual"}
          </button>}
          {!token && state !== "authorized" && <a href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">Voltar ao login</a>}
        </div>
        <p className="mt-6 text-center text-xs leading-5 text-slate-600">O link será validado somente quando você selecionar Continuar.</p>
      </section>
    </main>
  );
}
