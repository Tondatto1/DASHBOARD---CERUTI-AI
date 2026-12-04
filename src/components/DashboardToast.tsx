import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { dashboardToastStore, type DashboardToastMessage } from "../dashboard/toasts";

const toastStyle = {
  success: { icon: CheckCircle2, iconClass: "text-[#00A83E]", border: "border-emerald-200", title: "text-slate-900" },
  error: { icon: CircleAlert, iconClass: "text-rose-600", border: "border-rose-200", title: "text-rose-950" },
  warning: { icon: TriangleAlert, iconClass: "text-amber-600", border: "border-amber-200", title: "text-amber-950" },
  info: { icon: Info, iconClass: "text-sky-600", border: "border-sky-200", title: "text-slate-900" },
} as const;

export function DashboardToastCard({ toast, onDismiss }: { toast: DashboardToastMessage; onDismiss(): void }) {
  const reduceMotion = useReducedMotion();
  const style = toastStyle[toast.kind];
  const Icon = style.icon;
  return <motion.article
    layout={!reduceMotion}
    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
    animate={{ opacity: toast.exiting ? 0 : 1, x: toast.exiting && !reduceMotion ? 28 : 0, height: toast.exiting ? 0 : "auto" }}
    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 28 }}
    transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
    role={toast.kind === "error" ? "alert" : "status"}
    aria-atomic="true"
    aria-hidden={toast.exiting || undefined}
    className={`pointer-events-auto flex w-full items-start gap-3 overflow-hidden rounded-2xl border ${style.border} ${toast.kind === "warning" ? "bg-amber-50" : "bg-white"} p-4 text-slate-700 shadow-lg shadow-slate-900/10`}
  >
    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
    <span className="min-w-0 flex-1">
      {toast.title && <span className={`block text-sm font-semibold leading-5 ${style.title}`}>{toast.title}</span>}
      {toast.message && <span className={`${toast.title ? "mt-0.5 " : ""}block text-xs leading-5 text-slate-600`}>{toast.message}</span>}
      {toast.action && <button type="button" disabled={toast.exiting} onClick={() => { toast.action?.onClick(); onDismiss(); }} className="mt-2 inline-flex min-h-8 items-center rounded-lg border border-amber-300 bg-amber-100 px-3 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-50">{toast.action.label}</button>}
    </span>
    <button type="button" data-dashboard-toast-close="true" disabled={toast.exiting} aria-label="Fechar notificação" onClick={onDismiss} className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A83E]">
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  </motion.article>;
}

export function DashboardToaster() {
  const toasts = useSyncExternalStore(dashboardToastStore.subscribe, dashboardToastStore.getSnapshot, dashboardToastStore.getSnapshot);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div aria-label="Notificações" role="region" className="pointer-events-none fixed right-4 top-4 z-[var(--layer-toast)] w-[min(24rem,calc(100vw-2rem))] sm:right-6 sm:top-6">
      <div className="flex flex-col gap-3">
        {toasts.map((toast) => <DashboardToastCard key={toast.id} toast={toast} onDismiss={() => dashboardToastStore.dismiss(toast.id)} />)}
      </div>
    </div>,
    document.body,
  );
}
