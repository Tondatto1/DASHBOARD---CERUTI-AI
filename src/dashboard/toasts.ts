export type DashboardToastKind = "success" | "error" | "info" | "warning";
export interface DashboardToastAction {
  label: string;
  onClick: () => void;
}

export interface DashboardToastInput {
  kind: DashboardToastKind;
  title?: string;
  message: string;
  persistent?: boolean;
  action?: DashboardToastAction;
}

export interface DashboardToastMessage {
  id: number;
  kind: DashboardToastKind;
  title: string;
  message: string;
  persistent: boolean;
  exiting: boolean;
  action?: DashboardToastAction;
}

interface ToastScheduler {
  setTimeout(callback: () => void, delay: number): unknown;
  clearTimeout(timer: unknown): void;
}

const defaultScheduler: ToastScheduler = {
  setTimeout: (callback, delay) => globalThis.setTimeout(callback, delay),
  clearTimeout: (timer) => globalThis.clearTimeout(timer as ReturnType<typeof setTimeout>),
};

const AUTO_CLOSE_MS: Record<DashboardToastKind, number> = {
  success: 4_500,
  error: 0,
  info: 4_500,
  warning: 8_000,
};
const EXIT_MS = 220;
const MAX_VISIBLE_TOASTS = 4;

export function createDashboardToastStore(scheduler: ToastScheduler = defaultScheduler) {
  let snapshot: DashboardToastMessage[] = [];
  let nextId = 0;
  const listeners = new Set<() => void>();
  const timers = new Map<number, unknown>();

  const publish = () => listeners.forEach((listener) => listener());
  const remove = (id: number) => {
    const toast = snapshot.find((item) => item.id === id);
    if (!toast) return;
    if (toast.exiting) return;
    const timer = timers.get(id);
    if (timer !== undefined) scheduler.clearTimeout(timer);
    snapshot = snapshot.map((item) => item.id === id ? { ...item, exiting: true } : item);
    publish();
    timers.set(id, scheduler.setTimeout(() => {
      timers.delete(id);
      snapshot = snapshot.filter((item) => item.id !== id);
      publish();
    }, EXIT_MS));
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    show(input: DashboardToastInput) {
      const title = input.title?.trim() ?? "";
      const message = input.message.trim();
      const previous = snapshot.at(-1);
      if (previous && !previous.exiting && !previous.action && !input.action && previous.kind === input.kind && previous.title === title && previous.message === message) return previous.id;

      const id = ++nextId;
      const persistent = input.persistent ?? input.kind === "error";
      const toast: DashboardToastMessage = { id, kind: input.kind, title, message, persistent, exiting: false, ...(input.action ? { action: input.action } : {}) };
      snapshot = [...snapshot, toast];
      while (snapshot.length > MAX_VISIBLE_TOASTS) {
        const [expired, ...remaining] = snapshot;
        const expiredTimer = timers.get(expired!.id);
        if (expiredTimer !== undefined) scheduler.clearTimeout(expiredTimer);
        timers.delete(expired!.id);
        snapshot = remaining;
      }
      if (!persistent) {
        const timer = scheduler.setTimeout(() => remove(id), AUTO_CLOSE_MS[input.kind]);
        timers.set(id, timer);
      }
      publish();
      return id;
    },
    dismiss(id: number) { remove(id); },
    clear() {
      for (const timer of timers.values()) scheduler.clearTimeout(timer);
      timers.clear();
      if (snapshot.length === 0) return;
      snapshot = [];
      publish();
    },
  };
}

export const dashboardToastStore = createDashboardToastStore();

export function showDashboardToast(input: DashboardToastInput) {
  return dashboardToastStore.show(input);
}

export function showDashboardMessageToast(message: string) {
  const kind: DashboardToastKind = /(?:não foi|não possui|não pertence|falha|erro|inválid|cancelado|bloqueou|tente novamente)/iu.test(message)
    ? "error"
    : "success";
  return showDashboardToast({ kind, title: message, message: "" });
}
