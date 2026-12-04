import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarClock, Check, ChevronDown, CircleDollarSign, CreditCard, ExternalLink, FileText, Filter, History, ReceiptText, RefreshCw, X } from "lucide-react";
import { getDashboardBillingCharges, getDashboardBillingPayments, type DashboardBillingLedgerItem, type DashboardBillingLedgerPage, type DashboardOverviewSelection } from "../../auth/api";
import { PeriodSelector } from "../PeriodSelector";
import { billingPaymentMethodLabel, billingPaymentStatusLabel, formatBillingInstant, formatBillingMoney, formatCivilBillingDate } from "../../dashboard/billing-presentation";
import { safeInvoiceUrl } from "../../dashboard/billing-links";
import { dashboardDataCache } from "../../dashboard/cache";
import { dashboardKeys } from "../../dashboard/keys";

type LedgerKind = "payments" | "charges";

function civilDate(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateRange(selection: DashboardOverviewSelection): { from: string; to: string } {
  if (typeof selection !== "string") return selection;
  const days = Number(selection.slice(0, -1));
  return { from: civilDate(Math.max(0, days - 1)), to: civilDate(0) };
}

function ledgerDate(item: DashboardBillingLedgerItem) {
  return item.paidOn ?? item.dueOn ?? item.recordedAt?.slice(0, 10) ?? null;
}

function itemDateLabel(item: DashboardBillingLedgerItem) {
  if (item.paidOn) return `Pago em ${formatCivilBillingDate(item.paidOn) ?? "data indisponível"}`;
  if (item.dueOn) return `Vencimento ${formatCivilBillingDate(item.dueOn) ?? "data indisponível"}`;
  return item.recordedAt ? `Registrado em ${formatBillingInstant(item.recordedAt) ?? "data indisponível"}` : "Data não informada";
}

function rowTitle(item: DashboardBillingLedgerItem) {
  if (item.type.toLowerCase().includes("install")) return "Pagamento do plano";
  if (item.type.toLowerCase().includes("initial")) return "Contratação do plano";
  return "Movimentação financeira";
}

function BillingStatus({ status }: { status: string }) {
  const label = billingPaymentStatusLabel(status) ?? "Situação indisponível";
  const normalized = status.toLowerCase();
  const style = normalized === "received" || normalized === "confirmed"
    ? "bg-emerald-50 text-emerald-800"
    : normalized === "overdue" || normalized === "failed" || normalized === "chargeback"
      ? "bg-amber-50 text-amber-900"
      : "bg-slate-100 text-slate-700";
  return <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-xs font-semibold ${style}`}>{label}</span>;
}

function LedgerDocumentActions({ item }: { item: DashboardBillingLedgerItem }) {
  const invoiceUrl = safeInvoiceUrl(item.invoiceUrl);
  const receiptUrl = safeInvoiceUrl(item.receiptUrl);
  return invoiceUrl || receiptUrl ? <div className="flex justify-end gap-1.5">{invoiceUrl && <a aria-label="Abrir fatura" title="Abrir fatura" href={invoiceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><FileText className="h-4 w-4" aria-hidden="true" /></a>}{receiptUrl && <a aria-label="Abrir comprovante" title="Abrir comprovante" href={receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><ReceiptText className="h-4 w-4" aria-hidden="true" /></a>}</div> : <span className="pr-2 text-xs text-slate-300">—</span>;
}

function DesktopLedgerRecord({ item }: { item: DashboardBillingLedgerItem }) {
  const amount = formatBillingMoney(item.amount, item.currency) ?? "Valor indisponível";
  const method = billingPaymentMethodLabel(item.paymentMethod) ?? "Forma não identificada";
  return <tr className="border-b border-slate-100 last:border-0">
      <td className="whitespace-nowrap py-4 pl-5 pr-3 text-sm tabular-nums text-slate-600">{itemDateLabel(item)}</td>
      <td className="min-w-0 py-4 px-3"><p className="truncate text-sm font-semibold text-slate-900">{rowTitle(item)}</p><p className="mt-0.5 max-w-64 truncate text-xs text-slate-500" title={item.id}>Ref. {item.id}</p></td>
      <td className="whitespace-nowrap py-4 px-3 text-sm text-slate-600">{method}</td>
      <td className="whitespace-nowrap py-4 px-3"><BillingStatus status={item.status} /></td>
      <td className="whitespace-nowrap py-4 px-3 text-right text-base font-bold tabular-nums text-slate-950">{amount}</td>
      <td className="py-4 pl-3 pr-5 text-right"><LedgerDocumentActions item={item} /></td>
    </tr>;
}

function MobileLedgerRecord({ item }: { item: DashboardBillingLedgerItem }) {
  const amount = formatBillingMoney(item.amount, item.currency) ?? "Valor indisponível";
  const method = billingPaymentMethodLabel(item.paymentMethod) ?? "Forma não identificada";
  return <article className="flex items-start justify-between gap-3 px-4 py-4">
    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">{rowTitle(item)}</h3><BillingStatus status={item.status} /></div><p className="mt-1.5 text-xs text-slate-500">{itemDateLabel(item)} · {method}</p><p className="mt-1 max-w-52 truncate text-[11px] text-slate-400" title={item.id}>Ref. {item.id}</p></div>
    <div className="flex shrink-0 flex-col items-end gap-2"><p className="text-base font-bold tabular-nums text-slate-950">{amount}</p><LedgerDocumentActions item={item} /></div>
  </article>;
}

function EmptyLedger({ kind, filtered, onClear }: { kind: LedgerKind; filtered: boolean; onClear: () => void }) {
  const Icon = filtered ? Filter : kind === "charges" ? CalendarClock : CircleDollarSign;
  const title = filtered ? "Nenhum resultado com estes filtros" : kind === "charges" ? "Tudo em dia por aqui" : "Nenhum pagamento registrado ainda";
  const description = filtered ? "Ajuste ou limpe os filtros para ver outros registros já carregados." : kind === "charges" ? "Não encontramos cobranças pendentes ou vencidas nesta página." : "Quando houver pagamentos, eles aparecerão neste histórico.";
  return <div className="flex items-center gap-4 px-5 py-8 sm:px-7"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Icon className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-slate-900">{title}</h3><p className="mt-1 text-sm text-slate-500">{description}</p></div>{filtered && <button type="button" onClick={onClear} className="min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Limpar</button>}</div>;
}

export function BillingLedger({ accessToken, organizationId }: { accessToken: string; organizationId: string }) {
  const reduceMotion = useReducedMotion();
  const [kind, setKind] = useState<LedgerKind>("payments");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [pages, setPages] = useState<DashboardBillingLedgerPage[]>([]);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState("all");
  const [method, setMethod] = useState("all");
  const [period, setPeriod] = useState<DashboardOverviewSelection>("30d");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const queryKey = dashboardKeys.billingLedger(organizationId, kind, cursor);
  const snapshot = useSyncExternalStore(
    dashboardDataCache.subscribe,
    () => dashboardDataCache.getSnapshot<DashboardBillingLedgerPage>(queryKey),
    () => dashboardDataCache.getSnapshot<DashboardBillingLedgerPage>(queryKey),
  );
  const activeRange = dateRange(period);
  const hasFilters = status !== "all" || method !== "all" || typeof period !== "string" || period !== "30d";

  useEffect(() => dashboardDataCache.watch(["dashboard", organizationId, "billing"]), [organizationId]);
  useEffect(() => {
    let cancelled = false;
    void dashboardDataCache.fetch(queryKey, () => kind === "charges"
      ? getDashboardBillingCharges(accessToken, organizationId, { limit: 25, cursor })
      : getDashboardBillingPayments(accessToken, organizationId, { limit: 25, cursor }), retry > 0,
    ).then((page) => {
      if (!cancelled) setPages((current) => {
        const index = current.findIndex((entry) => entry.items[0]?.id === page.items[0]?.id);
        if (index >= 0) return current.map((entry, position) => position === index ? page : entry);
        return [...current, page];
      });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [accessToken, organizationId, kind, cursor, queryKey.join(":"), retry]);

  useEffect(() => {
    setCursor(undefined);
    setPages([]);
    setStatus("all");
    setMethod("all");
    setPeriod("30d");
  }, [kind, organizationId]);

  const items = pages.flatMap((page) => page.items);
  const filteredItems = items.filter((item) => {
    const date = ledgerDate(item);
    return (status === "all" || item.status === status)
      && (method === "all" || item.paymentMethod === method)
      && date !== null && date >= activeRange.from && date <= activeRange.to;
  });
  const nextCursor = pages.at(-1)?.nextCursor ?? null;
  const isLoading = snapshot.isFetching && !snapshot.data && items.length === 0;
  const failure = snapshot.error as { status?: unknown; name?: unknown } | undefined;
  const errorMessage = failure?.status === 401 ? "Sua sessão expirou. Entre novamente para consultar pagamentos."
    : failure?.status === 403 ? "Você não tem acesso aos pagamentos desta organização."
      : failure?.status === 404 ? "Não encontramos esta organização ou seus pagamentos."
        : failure?.status === 409 ? "A organização selecionada mudou. Atualize os dados e tente de novo."
          : failure?.name === "AbortError" ? "A consulta demorou mais que o esperado. Tente novamente."
            : typeof failure?.status === "number" && failure.status >= 500 ? "O serviço de pagamentos está indisponível no momento."
              : "Não foi possível carregar os pagamentos. Verifique sua conexão e tente novamente.";
  const clearFilters = () => { setStatus("all"); setMethod("all"); setPeriod("30d"); };
  const chooseKind = (nextKind: LedgerKind) => {
    if (nextKind === kind) return;
    setKind(nextKind);
    setCursor(undefined);
    setPages([]);
    clearFilters();
  };

  return <section aria-labelledby="billing-ledger-title" className="min-w-0 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
    <header className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800"><History className="h-4 w-4" aria-hidden="true" /></span><h2 id="billing-ledger-title" className="text-base font-bold tracking-tight text-slate-950">Atividade financeira</h2></div><p className="mt-1.5 pl-10 text-sm text-slate-500">Pagamentos e cobranças da organização.</p>{snapshot.isFetching && snapshot.data && <p role="status" className="mt-1 pl-10 text-xs text-emerald-800">Atualizando registros…</p>}</div>
      <div role="group" aria-label="Tipo de movimentação" className="inline-flex min-h-10 w-full items-center rounded-xl bg-slate-100 p-1 sm:w-auto">
        {([ ["payments", "Pagamentos"], ["charges", "Cobranças pendentes"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => chooseKind(value)} className={`relative min-h-9 flex-1 rounded-lg px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:flex-none sm:px-3 sm:text-sm ${kind === value ? "text-slate-950" : "text-slate-500 hover:text-slate-800"}`}>
          {kind === value && <motion.span layoutId="billing-ledger-kind" transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }} className="absolute inset-0 rounded-lg bg-white shadow-sm" aria-hidden="true" />}
          <span className="relative whitespace-nowrap">{label}</span>
        </button>)}
      </div>
    </header>

    <div className="flex flex-col gap-3 bg-slate-50/70 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-6 lg:flex-nowrap lg:justify-between">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><Filter className="h-4 w-4 text-slate-500" aria-hidden="true" />Filtros{hasFilters && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-100 px-1 text-[11px] font-bold text-emerald-900">{Number(status !== "all") + Number(method !== "all") + Number(typeof period !== "string" || period !== "30d")}</span>}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? "rotate-180" : ""}`} aria-hidden="true" /></button>
        <PeriodSelector value={period} onChange={setPeriod} accent="emerald" ariaLabel="Filtrar pagamentos por período" className="min-w-0 flex-1 sm:flex-none" nowrapPresets />
        {hasFilters && <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">Limpar filtros<X className="h-3.5 w-3.5" aria-hidden="true" /></button>}
      </div>
      <p className="text-sm text-slate-500">Filtros aplicados aos registros carregados.</p>
    </div>

    <AnimatePresence initial={false}>
      {filtersOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={reduceMotion ? undefined : { opacity: 0, height: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className="overflow-hidden border-b border-slate-100">
        <div className="grid gap-4 px-5 py-5 sm:grid-cols-2 sm:px-6">
          <label className="grid gap-1.5 text-sm font-semibold text-slate-600">Situação<select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"><option value="all">Todas as situações</option>{[...new Set(items.map((item) => item.status))].map((value) => <option key={value} value={value}>{billingPaymentStatusLabel(value) ?? value}</option>)}</select></label>
          <label className="grid gap-1.5 text-sm font-semibold text-slate-600">Forma de pagamento<select value={method} onChange={(event) => setMethod(event.target.value)} className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"><option value="all">Todas as formas</option>{[...new Set(items.map((item) => item.paymentMethod))].map((value) => <option key={value} value={value}>{billingPaymentMethodLabel(value) ?? value}</option>)}</select></label>
        </div>
      </motion.div>}
    </AnimatePresence>

    {snapshot.error && !items.length && <div role="alert" className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-rose-800">{errorMessage}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Tentar novamente</button></div>}
    {snapshot.error && items.length > 0 && <p role="status" className="px-5 pt-3 text-xs text-amber-800">A atualização falhou; exibindo os registros carregados anteriormente.</p>}
    {isLoading && <div aria-busy="true" className="space-y-3 p-4 sm:p-6"><div className="h-10 animate-pulse rounded-lg bg-slate-100" /><div className="h-14 animate-pulse rounded-lg bg-slate-100" /><div className="h-14 animate-pulse rounded-lg bg-slate-100" /><span className="sr-only">Carregando atividade financeira</span></div>}
    {!isLoading && !snapshot.error && filteredItems.length === 0 && <EmptyLedger kind={kind} filtered={hasFilters && items.length > 0} onClear={clearFilters} />}

    {filteredItems.length > 0 && <div className="min-w-0">
      <div className="hidden min-w-0 overflow-x-auto sm:block"><table className="w-full min-w-[900px] text-left"><thead><tr className="bg-white text-xs font-semibold uppercase tracking-wide text-slate-400"><th className="py-4 pl-6 pr-3">Data</th><th className="px-3 py-4">Descrição</th><th className="px-3 py-4">Forma</th><th className="px-3 py-4">Situação</th><th className="px-3 py-4 text-right">Valor</th><th className="py-4 pl-3 pr-6 text-right">Documentos</th></tr></thead><tbody>{filteredItems.map((item) => <DesktopLedgerRecord key={item.id} item={item} />)}</tbody></table></div>
      <div className="divide-y divide-slate-100 sm:hidden">{filteredItems.map((item) => <MobileLedgerRecord key={item.id} item={item} />)}</div>
    </div>}

    <footer className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p className="text-xs text-slate-500">{items.length} registro(s) carregado(s){items.length ? " · até 25 por página" : ""}</p>
      <div className="flex gap-2">{pages.length > 1 && <button type="button" onClick={() => { setPages([]); setCursor(undefined); }} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Voltar ao início</button>}{nextCursor && <button type="button" disabled={snapshot.isFetching} onClick={() => setCursor(nextCursor)} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-transform hover:-translate-y-px hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60">{snapshot.isFetching ? "Carregando…" : "Carregar mais"}</button>}</div>
    </footer>
  </section>;
}
