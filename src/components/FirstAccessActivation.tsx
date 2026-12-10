import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, LoaderCircle, LockKeyhole, LogOut } from "lucide-react";
import { ApiError, completeDashboardFirstAccess, type AccessSession } from "../auth/api";
import GradientWaves from "./GradientWaves";

type ActivationState = "waiting" | "submitting" | "authorized" | "unavailable" | "email-error" | "rate-limited" | "conflict" | "temporary-error";

function retryAfterDeadline(value: string | null) {
  if (!value) return Date.now() + 60_000;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Date.now() + seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? date : Date.now() + 60_000;
}

export function resolveFirstAccessError(error: unknown): { state: ActivationState; keepToken: boolean; message: string; retryAt?: number } {
  const apiError = error instanceof ApiError ? error : null;
  const code = apiError?.code.toUpperCase() ?? "";
  if (apiError?.status === 429 || code === "RATE_LIMITED") {
    return { state: "rate-limited", keepToken: true, message: "Muitas tentativas em sequência. Aguarde antes de continuar.", retryAt: retryAfterDeadline(apiError.retryAfter) };
  }
  if (apiError?.status === 401 || code.includes("TOKEN_INVALID") || code.includes("TOKEN_EXPIRED") || code.includes("TOKEN_USED")) {
    return { state: "unavailable", keepToken: false, message: "Este link não está mais disponível. Solicite um novo acesso pelo Agent Ceruti." };
  }
  if (code.includes("EMAIL") || apiError?.status === 400 || apiError?.status === 422) {
    return { state: "email-error", keepToken: true, message: "Não foi possível concluir com este e-mail. Confira o endereço informado e tente novamente." };
  }
  if (apiError?.status === 409 || code.includes("SESSION_CONFLICT")) {
    return { state: "conflict", keepToken: true, message: "Você já está conectado a outra conta. Saia dessa conta para continuar com o link recebido." };
  }
  return { state: "temporary-error", keepToken: false, message: "Não foi possível concluir seu acesso. Por segurança, solicite um novo link pelo Agent Ceruti." };
}

export function FirstAccessActivation({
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
  const [email, setEmail] = useState("");
  const [state, setState] = useState<ActivationState>(initialToken ? "waiting" : "unavailable");
  const [message, setMessage] = useState(initialToken ? "" : "Este link não está mais disponível. Solicite um novo acesso pelo Agent Ceruti.");
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [signingOut, setSigningOut] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (state !== "rate-limited" || retryAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt, state]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !email.trim() || submittingRef.current || (retryAt !== null && Date.now() < retryAt)) return;
    submittingRef.current = true;
    setState("submitting");
    setMessage("");
    setRetryAt(null);
    let session: AccessSession;
    try {
      session = await completeDashboardFirstAccess(token, email);
    } catch (error) {
      const result = resolveFirstAccessError(error);
      setState(result.state);
      setMessage(result.message);
      if (!result.keepToken) setToken(null);
      setRetryAt(result.retryAt ?? null);
      submittingRef.current = false;
      return;
    }

    setToken(null);
    setState("authorized");
    setMessage("Cadastro concluído. Estamos abrindo seu Dashboard.");
    try {
      await onAuthenticated(session);
    } catch {
      setMessage("Seu acesso foi confirmado, mas não foi possível carregar o Dashboard agora. Atualize a página para continuar.");
    } finally {
      submittingRef.current = false;
    }
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (await onSignOutCurrentSession() && token) {
        setState("waiting");
        setMessage("Agora você pode continuar seu cadastro.");
      }
    } finally {
      setSigningOut(false);
    }
  };

  const waitingForRateLimit = retryAt !== null && now < retryAt;
  const secondsRemaining = waitingForRateLimit ? Math.max(1, Math.ceil((retryAt - now) / 1000)) : 0;
  const icon = state === "submitting" ? <LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" />
    : state === "authorized" ? <CheckCircle2 className="h-5 w-5" />
      : state === "rate-limited" ? <Clock3 className="h-5 w-5" />
        : state === "waiting" ? <LockKeyhole className="h-5 w-5" />
          : <AlertCircle className="h-5 w-5" />;

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-[#03170d] to-slate-950 px-4 py-10 text-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <GradientWaves horizonColor="#022013" waveColor="#00a83e" crestColor="#d1fae5" speed={0.35} amplitude={2.5} waveScale={0.6} waveRatio={0.9} swell={35} turbulence={20} tilt={1.11} zoom={1.0} height={5.5} fogDepth={15} detail="medium" brightness={1.0} opacity={1.0} mouseInteraction={false} grain parallaxStrength={0.5} grainIntensity={0.04} />
      </div>
      <section aria-labelledby="first-access-title" className="relative z-10 w-full max-w-lg rounded-3xl border border-emerald-400/30 bg-white/95 p-7 shadow-2xl shadow-black/35 ring-1 ring-white/25 backdrop-blur-xl sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00875a]">{icon}</div>
        <h1 id="first-access-title" className="mt-6 text-center text-2xl font-bold tracking-tight sm:text-3xl">Bem-vindo ao Ceruti!</h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-slate-600 sm:text-base">Informe seu e-mail para concluir seu cadastro e acessar o Dashboard.</p>
        {message && <p role="status" aria-live="polite" className={`mt-6 rounded-xl px-4 py-3 text-sm leading-5 ${state === "conflict" || state === "unavailable" || state === "email-error" || state === "temporary-error" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>{message}</p>}
        {state === "rate-limited" && waitingForRateLimit && <p className="mt-3 text-center text-sm text-slate-500">Você poderá tentar novamente em {secondsRemaining}s.</p>}
        {token && state !== "authorized" && <form className="mt-7 grid gap-4" onSubmit={(event) => void submit(event)}>
          <div>
            <label htmlFor="first-access-email" className="mb-2 block text-sm font-semibold text-slate-700">E-mail</label>
            <input id="first-access-email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={state === "submitting"} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50" />
          </div>
          <button type="submit" disabled={state === "submitting" || waitingForRateLimit || (state === "conflict" && hasCurrentSession)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
            {state === "submitting" ? "Concluindo cadastro…" : "Acessar Dashboard"}{state !== "submitting" && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
          </button>
        </form>}
        {state === "conflict" && hasCurrentSession && token && <button type="button" onClick={() => void signOut()} disabled={signingOut} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-60">
          <LogOut aria-hidden="true" className="h-4 w-4" />{signingOut ? "Saindo da conta…" : "Sair da conta atual"}
        </button>}
        {!token && state !== "authorized" && <a href="/" className="mt-7 inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">Voltar ao login</a>}
      </section>
    </main>
  );
}
