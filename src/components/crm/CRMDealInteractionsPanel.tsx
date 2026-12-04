import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BadgeDollarSign, CalendarClock, CalendarDays, Check, CheckCircle2, Clock3, LoaderCircle, MapPin, Package, Phone, Plus, RotateCcw, StickyNote, UsersRound, X } from "lucide-react";
import type { CrmDealInteraction, CrmDealInteractionInput, CrmDealInteractionType, createCrmClient } from "../../dashboard/crm/api";
import { buildDealInteractionInput, CRM_DEAL_INTERACTION_TYPES, dealInteractionErrorState, dealInteractionType, isUncertainDealInteractionCreate } from "../../dashboard/crm/deal-interactions";
import { defaultCrmInteractionCustomRange, resolveCrmInteractionPeriod, type CrmInteractionDateRange, type CrmInteractionPeriod } from "../../dashboard/crm/interaction-period";
import { showDashboardMessageToast } from "../../dashboard/toasts";
import { formatCrmInteractionDate } from "../../dashboard/crm/interaction-date";

type Client = Pick<ReturnType<typeof createCrmClient>, "listDealInteractions" | "createDealInteraction">;
type Props = { client: Client; dealId: string; archived: boolean; canCreate: boolean; onDraftStateChange?: (state: { open: boolean; dirty: boolean; retryPending: boolean }) => void };
type FormErrors = Partial<Record<"type" | "content" | "title" | "productName" | "occurredAt", string>>;
type PendingRetry = { key: string; body: CrmDealInteractionInput };

const input = "min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-70";
const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#008a33] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e] disabled:cursor-not-allowed disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00a83e] disabled:cursor-not-allowed disabled:opacity-50";
const labelClass = "mb-1 block text-xs font-semibold text-slate-700";
const icons = { note: StickyNote, product: Package, offer: BadgeDollarSign, call: Phone, meeting: UsersRound, visit: MapPin, followUp: CheckCircle2 } as const;
const iconColors: Record<CrmDealInteractionType, string> = {
  NOTE: "bg-slate-100 text-slate-600", PRODUCT_MENTIONED: "bg-sky-50 text-sky-700", OFFER_MADE: "bg-emerald-50 text-emerald-700",
  CALL: "bg-indigo-50 text-indigo-700", MEETING: "bg-violet-50 text-violet-700", VISIT: "bg-amber-50 text-amber-700", FOLLOW_UP_COMPLETED: "bg-teal-50 text-teal-700",
};
const typeLabels = Object.fromEntries(CRM_DEAL_INTERACTION_TYPES.map(({ value, label }) => [value, label])) as Record<CrmDealInteractionType, string>;

function apiCode(error: unknown) { return (error as { code?: string } | null)?.code; }
function fieldError(text: string) { return <span className="mt-1 block text-xs text-rose-700">{text}</span>; }
export function formatTimestamp(value: string | null | undefined) {
  return formatCrmInteractionDate(value);
}
function Skeleton() {
  return <div role="status" aria-label="Carregando histórico de interações" aria-busy="true" className="space-y-5 py-3">
    <span className="sr-only">Carregando histórico de interações.</span>
    {[0, 1, 2].map((item) => <div key={item} className="flex gap-3"><span className="ceruti-skeleton h-9 w-9 shrink-0 rounded-full" /><div className="min-w-0 flex-1 space-y-2 pt-1"><div className="ceruti-skeleton h-3 w-2/5 rounded" /><div className="ceruti-skeleton h-3 w-full rounded" /><div className="ceruti-skeleton h-3 w-4/5 rounded" /></div></div>)}
  </div>;
}

export function CRMDealInteractionItem({ item, index = 0, total = 1, reduceMotion = false }: { item: CrmDealInteraction; index?: number; total?: number; reduceMotion?: boolean | null }) {
  const metadata = dealInteractionType(item.type);
  const Icon = icons[metadata.icon];
  return <motion.li layout={!reduceMotion} initial={reduceMotion ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18, delay: reduceMotion ? 0 : Math.min(index * 0.025, 0.15) }} className="relative flex gap-3 pb-5 last:pb-0">
    {index < total - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[17px] top-9 w-px bg-slate-200" />}
    <span aria-hidden="true" className={`relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconColors[item.type]}`}><Icon size={16} /></span>
    <article className="min-w-0 flex-1 border-b border-slate-100 pb-4 last:border-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1"><div className="min-w-0"><h4 className="break-words text-sm font-semibold leading-5 text-slate-900">{item.title?.trim() || metadata.label}</h4><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${iconColors[item.type]}`}><Icon size={11} className="mr-1" aria-hidden="true" />{typeLabels[item.type]}</span></div><time dateTime={item.occurredAt ?? undefined} className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500"><CalendarClock size={12} aria-hidden="true" />{formatTimestamp(item.occurredAt)}</time></div>
      <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-5 text-slate-700">{item.content}</p>
      {item.productName && <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"><Package size={13} className="shrink-0 text-emerald-700" /><span className="truncate">{item.productName}</span></p>}
      <p className="mt-2 text-[11px] text-slate-500">Por <span className="font-medium text-slate-700">{item.author.name}</span></p>
    </article>
  </motion.li>;
}

export function CRMDealInteractionsPanel({ client, dealId, archived, canCreate, onDraftStateChange }: Props) {
  const reduceMotion = useReducedMotion();
  const [items, setItems] = useState<CrmDealInteraction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);
  const [typeFilter, setTypeFilter] = useState<CrmDealInteractionType | "">("");
  const [period, setPeriod] = useState<CrmInteractionPeriod>("all");
  const [customRange, setCustomRange] = useState<CrmInteractionDateRange>(() => defaultCrmInteractionCustomRange());
  const [draftPeriod, setDraftPeriod] = useState<CrmInteractionPeriod>("all");
  const [draftRange, setDraftRange] = useState<CrmInteractionDateRange>(() => defaultCrmInteractionCustomRange());
  const [periodOpen, setPeriodOpen] = useState(false);
  const [periodError, setPeriodError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [interactionType, setInteractionType] = useState<CrmDealInteractionType>("NOTE");
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [productName, setProductName] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [createError, setCreateError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingRetry, setPendingRetry] = useState<PendingRetry | null>(null);
  const [createBlocked, setCreateBlocked] = useState<"disabled" | "forbidden" | "conflict" | null>(null);
  const [refresh, setRefresh] = useState(0);
  const requestSequence = useRef(0);
  const createLock = useRef(false);
  const draftDirty = Boolean(content.trim() || title.trim() || productName.trim() || occurredAt || interactionType !== "NOTE");
  const periodTriggerRef = useRef<HTMLButtonElement>(null);
  const periodPopoverRef = useRef<HTMLDivElement>(null);
  const registerInteractionButtonRef = useRef<HTMLButtonElement>(null);
  const interactionTypeRef = useRef<HTMLSelectElement>(null);
  const wasFormOpen = useRef(false);
  const productAllowed = CRM_DEAL_INTERACTION_TYPES.find(({ value }) => value === interactionType)?.supportsProduct === true;
  const resolvedPeriod = useMemo(() => resolveCrmInteractionPeriod(period, customRange), [period, customRange]);
  const interactionQuery = useMemo(() => {
    return { ...(typeFilter ? { type: typeFilter } : {}), ...resolvedPeriod.query, limit: 20 };
  }, [resolvedPeriod, typeFilter]);

  useEffect(() => {
    if (!periodOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !periodPopoverRef.current?.contains(event.target) && !periodTriggerRef.current?.contains(event.target)) setPeriodOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setPeriodOpen(false); periodTriggerRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [periodOpen]);

  useEffect(() => {
    onDraftStateChange?.({ open: formOpen, dirty: draftDirty || Boolean(pendingRetry), retryPending: Boolean(pendingRetry) });
  }, [draftDirty, formOpen, onDraftStateChange, pendingRetry]);

  useEffect(() => {
    if (formOpen) {
      wasFormOpen.current = true;
      interactionTypeRef.current?.focus();
    } else if (wasFormOpen.current) {
      wasFormOpen.current = false;
      registerInteractionButtonRef.current?.focus();
    }
  }, [formOpen]);

  useEffect(() => {
    const requestId = ++requestSequence.current;
    let active = true;
    setLoading(true);
    setLoadError(null);
    setMoreError(null);
    setItems([]);
    setNextCursor(null);
    if (resolvedPeriod.error) {
      setPeriodError(resolvedPeriod.error);
      setLoading(false);
      return () => { active = false; };
    }
    setPeriodError("");
    void client.listDealInteractions(dealId, interactionQuery).then((page) => {
      if (!active || requestId !== requestSequence.current) return;
      setItems(page.items);
      setNextCursor(page.nextCursor);
    }).catch((error: unknown) => {
      if (active && requestId === requestSequence.current) setLoadError(error);
    }).finally(() => {
      if (active && requestId === requestSequence.current) setLoading(false);
    });
    return () => { active = false; };
  }, [client, dealId, interactionQuery, refresh, resolvedPeriod.error]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    const requestId = requestSequence.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await client.listDealInteractions(dealId, { ...interactionQuery, cursor: nextCursor });
      if (requestId !== requestSequence.current) return;
      setItems((current) => [...current, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (error) {
      if (requestId === requestSequence.current) setMoreError(error);
    } finally {
      if (requestId === requestSequence.current) setLoadingMore(false);
    }
  }, [client, dealId, interactionQuery, loadingMore, nextCursor]);

  const closeForm = () => {
    if (saving || pendingRetry) return;
    if ((content.trim() || title.trim() || productName.trim() || occurredAt || interactionType !== "NOTE") && !window.confirm("Descartar a interação não salva?")) return;
    setFormOpen(false);
    setInteractionType("NOTE");
    setContent(""); setTitle(""); setProductName(""); setOccurredAt("");
    setFormErrors({});
    setCreateError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createLock.current || saving || createBlocked || archived || !canCreate) return;
    setCreateError("");
    const built = buildDealInteractionInput({ type: interactionType, content, title, productName, occurredAt });
    setFormErrors(built.errors);
    if (!built.input) return;
    const body: CrmDealInteractionInput = built.input;
    const attempt = pendingRetry ?? { key: globalThis.crypto.randomUUID(), body };
    createLock.current = true;
    setSaving(true);
    try {
      const confirmed = await client.createDealInteraction(dealId, attempt.body, attempt.key);
      if (!confirmed.result?.id) throw new Error("A API não confirmou a interação registrada.");
      showDashboardMessageToast("Interação registrada com sucesso.");
      setContent(""); setTitle(""); setProductName(""); setOccurredAt(""); setInteractionType("NOTE");
      setFormErrors({}); setPendingRetry(null); setFormOpen(false); setRefresh((current) => current + 1);
    } catch (error) {
      const code = apiCode(error);
      if (code === "CRM_VALIDATION_ERROR") setCreateError("Confira os dados da interação e tente novamente.");
      else if (code === "IDEMPOTENCY_KEY_REUSED") { setCreateBlocked("conflict"); setCreateError("O registro entrou em conflito com uma tentativa anterior. Atualize o histórico antes de continuar."); }
      else if (code === "CRM_FEATURE_DISABLED") { setCreateBlocked("disabled"); setCreateError("O registro de interações está desabilitado no momento."); }
      else if (code === "CRM_ACTION_FORBIDDEN") { setCreateBlocked("forbidden"); setCreateError("Seu perfil não tem permissão para registrar nesta oportunidade."); }
      else if (code === "CRM_INVALID_TRANSITION" || archived) setCreateError("Oportunidades arquivadas permitem consulta, mas não novos registros.");
      else if (code === "IDEMPOTENCY_REQUEST_IN_PROGRESS" || isUncertainDealInteractionCreate(error)) {
        setPendingRetry(attempt);
        setCreateError("Não foi possível confirmar o resultado. Tente novamente para consultar a mesma tentativa com a mesma chave.");
      } else setCreateError("Não foi possível registrar a interação. Confira os dados e tente novamente.");
    } finally { createLock.current = false; setSaving(false); }
  };

  const errorState = loadError ? dealInteractionErrorState(loadError) : null;
  const createAvailable = canCreate && !archived && !createBlocked && errorState?.kind !== "disabled" && errorState?.kind !== "forbidden";
  const showCreateForm = formOpen && (createAvailable || Boolean(createBlocked));
  const filtersActive = Boolean(typeFilter || period !== "all");
  const applyPeriod = (nextPeriod: CrmInteractionPeriod, range = draftRange) => {
    if (nextPeriod === "custom") {
      const result = resolveCrmInteractionPeriod(nextPeriod, range);
      if (result.error) { setPeriodError(result.error); return; }
      setCustomRange(range);
    }
    setPeriod(nextPeriod);
    setPeriodError("");
    setPeriodOpen(false);
  };
  const clearFilters = () => { setTypeFilter(""); setPeriod("all"); setPeriodError(""); setPeriodOpen(false); };

  return <section aria-label="Histórico de interações da oportunidade" className="relative space-y-3">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="crm-interaction-type-filter">Filtrar por tipo</label>
        <select id="crm-interaction-type-filter" aria-label="Filtrar por tipo de interação" className="min-h-9 max-w-[min(14rem,65vw)] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as CrmDealInteractionType | "")}><option value="">Todas as interações</option>{CRM_DEAL_INTERACTION_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label === "Oferta realizada" ? "Ofertas" : option.label === "Ligação" ? "Ligações" : option.label === "Reunião" ? "Reuniões" : option.label === "Visita" ? "Visitas" : option.label === "Observação" ? "Observações" : option.label === "Produto mencionado" ? "Produtos mencionados" : option.label}</option>)}</select>
        <div className="relative">
          <button ref={periodTriggerRef} type="button" className={secondary + " min-h-9 rounded-lg px-2.5 py-1.5 text-xs"} aria-haspopup="dialog" aria-expanded={periodOpen} onClick={() => { setDraftPeriod(period); setDraftRange(customRange); setPeriodError(""); setPeriodOpen((open) => !open); }}><CalendarDays size={14} aria-hidden="true" />Período{period !== "all" && <span aria-label="Filtro de período ativo" className="h-1.5 w-1.5 rounded-full bg-[#00a83e]" />}</button>
          {periodOpen && <div ref={periodPopoverRef} role="dialog" aria-label="Filtrar por período" className="absolute left-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
            <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-semibold text-slate-900">Período</h4><button type="button" aria-label="Fechar filtro de período" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={() => setPeriodOpen(false)}><X size={14} /></button></div>
            <div role="group" aria-label="Período rápido" className="grid gap-1">
              {([ ["all", "Todo o período"], ["last7", "Últimos 7 dias"], ["last30", "Últimos 30 dias"], ["custom", "Personalizado"] ] as const).map(([value, label]) => <button key={value} type="button" className={`flex min-h-9 items-center justify-between rounded-lg px-2.5 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e] ${draftPeriod === value ? "bg-emerald-50 font-semibold text-emerald-800" : "text-slate-700 hover:bg-slate-50"}`} aria-pressed={draftPeriod === value} onClick={() => { setDraftPeriod(value); setPeriodError(""); if (value !== "custom") applyPeriod(value); }}>{label}{draftPeriod === value && <Check size={14} aria-hidden="true" />}</button>)}
            </div>
            {draftPeriod === "custom" && <div className="mt-3 space-y-2 border-t border-slate-100 pt-3"><div className="grid grid-cols-2 gap-2"><label className="text-xs font-medium text-slate-600" htmlFor="crm-interaction-from">Data inicial<input id="crm-interaction-from" type="date" className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" value={draftRange.from} onChange={(event) => setDraftRange((current) => ({ ...current, from: event.target.value }))} /></label><label className="text-xs font-medium text-slate-600" htmlFor="crm-interaction-to">Data final<input id="crm-interaction-to" type="date" className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 px-2 text-xs text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" value={draftRange.to} onChange={(event) => setDraftRange((current) => ({ ...current, to: event.target.value }))} /></label></div>{periodError && <p role="alert" className="text-xs text-rose-700">{periodError}</p>}<div className="flex justify-end"><button type="button" className={primary + " min-h-9 px-3 py-1.5 text-xs"} onClick={() => applyPeriod("custom")}>Aplicar período</button></div></div>}
          </div>}
        </div>
        {filtersActive && <button type="button" className="min-h-9 rounded-lg px-2 text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00a83e]" onClick={clearFilters}>Limpar filtros</button>}
      </div>
      {createAvailable && !formOpen && <button ref={registerInteractionButtonRef} type="button" className={primary + " min-h-9 rounded-lg px-3 py-1.5 text-xs"} onClick={() => { setFormOpen(true); setCreateError(""); }}><Plus size={15} aria-hidden="true" /><span className="hidden sm:inline">Registrar interação</span><span className="sm:hidden">Registrar</span></button>}
    </div>
    {archived && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">Oportunidade arquivada. O histórico está disponível para consulta.</p>}
    <AnimatePresence initial={false}>
      {showCreateForm && <motion.form key="interaction-form" aria-label="Registrar interação comercial" noValidate onSubmit={(event) => void submit(event)} initial={reduceMotion ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }} className="overflow-hidden border-t border-slate-100 pt-3">
        <div className="space-y-3 pb-1">
          <h4 className="text-sm font-semibold text-slate-800">Registrar interação</h4>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div><label className={labelClass} htmlFor="crm-interaction-kind">Tipo de interação <span aria-hidden="true" className="text-rose-700">*</span></label><select ref={interactionTypeRef} id="crm-interaction-kind" required className={input} value={interactionType} disabled={saving || Boolean(pendingRetry)} onChange={(event) => { setInteractionType(event.target.value as CrmDealInteractionType); setFormErrors((current) => ({ ...current, type: undefined })); }} aria-invalid={Boolean(formErrors.type)}>{CRM_DEAL_INTERACTION_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select>{formErrors.type && fieldError(formErrors.type)}</div>
            <div><label className={labelClass} htmlFor="crm-interaction-title">Título <span className="font-normal text-slate-400">(opcional)</span></label><input id="crm-interaction-title" className={input} maxLength={240} value={title} disabled={saving || Boolean(pendingRetry)} onChange={(event) => { setTitle(event.target.value); setFormErrors((current) => ({ ...current, title: undefined })); }} placeholder="Ex.: Apresentação da proposta" aria-invalid={Boolean(formErrors.title)} aria-describedby="crm-interaction-title-error" />{formErrors.title && <span id="crm-interaction-title-error">{fieldError(formErrors.title)}</span>}</div>
          </div>
          <div><label className={labelClass} htmlFor="crm-interaction-content">Descrição <span aria-hidden="true" className="text-rose-700">*</span></label><textarea id="crm-interaction-content" required rows={3} maxLength={10_000} className={input + " resize-y"} value={content} disabled={saving || Boolean(pendingRetry)} onChange={(event) => { setContent(event.target.value); setFormErrors((current) => ({ ...current, content: undefined })); }} placeholder="Descreva o que aconteceu" aria-invalid={Boolean(formErrors.content)} aria-describedby="crm-interaction-content-error" />{formErrors.content && <span id="crm-interaction-content-error">{fieldError(formErrors.content)}</span>}</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {productAllowed && <div><label className={labelClass} htmlFor="crm-interaction-product">Produto <span className="font-normal text-slate-400">(opcional)</span></label><input id="crm-interaction-product" className={input} maxLength={240} value={productName} disabled={saving || Boolean(pendingRetry)} onChange={(event) => { setProductName(event.target.value); setFormErrors((current) => ({ ...current, productName: undefined })); }} placeholder="Ex.: Nutri 200" aria-invalid={Boolean(formErrors.productName)} aria-describedby="crm-interaction-product-error" />{formErrors.productName && <span id="crm-interaction-product-error">{fieldError(formErrors.productName)}</span>}</div>}
            <div><label className={labelClass} htmlFor="crm-interaction-occurred-at">Data e horário <span className="font-normal text-slate-400">(opcional)</span></label><input id="crm-interaction-occurred-at" type="datetime-local" className={input} value={occurredAt} disabled={saving || Boolean(pendingRetry)} onChange={(event) => { setOccurredAt(event.target.value); setFormErrors((current) => ({ ...current, occurredAt: undefined })); }} aria-invalid={Boolean(formErrors.occurredAt)} aria-describedby="crm-interaction-occurred-at-error" />{formErrors.occurredAt && <span id="crm-interaction-occurred-at-error">{fieldError(formErrors.occurredAt)}</span>}</div>
          </div>
          {createError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-800">{createError}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">{createBlocked === "conflict" && <button type="button" className={secondary} onClick={() => setRefresh((current) => current + 1)}><RotateCcw size={14} />Atualizar histórico</button>}<button type="button" className={secondary} onClick={closeForm} disabled={saving || Boolean(pendingRetry)}>Cancelar</button><button type="submit" className={primary} disabled={saving || Boolean(createBlocked) || (!pendingRetry && !content.trim())}>{saving ? <><LoaderCircle size={15} className="animate-spin" />Salvando…</> : pendingRetry ? <><RotateCcw size={15} />Tentar novamente com a mesma chave</> : "Salvar interação"}</button></div>
        </div>
      </motion.form>}
    </AnimatePresence>
    {loading ? <Skeleton /> : errorState && items.length === 0 ? <div role={errorState.kind === "error" ? "alert" : "status"} className={`rounded-xl border px-3 py-4 text-sm ${errorState.kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
      <p>{errorState.message}</p>{errorState.kind === "error" && <button type="button" className={secondary + " mt-3"} onClick={() => setRefresh((current) => current + 1)}><RotateCcw size={14} />Tentar novamente</button>}
    </div> : periodError ? null : items.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 px-3 py-8 text-center"><Clock3 size={20} className="mx-auto text-slate-400" /><p className="mt-2 text-sm font-semibold text-slate-700">Nenhuma interação encontrada</p><p className="mt-1 text-xs text-slate-500">As interações registradas aparecerão aqui.</p></div> : <>
      <AnimatePresence mode="popLayout" initial={false}>
        <ol aria-label="Histórico de interações, mais recentes primeiro" className="relative space-y-0">
          {items.map((item, index) => <CRMDealInteractionItem key={item.id} item={item} index={index} total={items.length} reduceMotion={reduceMotion} />)}
        </ol>
      </AnimatePresence>
      {nextCursor && <button type="button" className={secondary + " w-full"} onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? <><LoaderCircle size={15} className="animate-spin" />Carregando…</> : "Carregar mais"}</button>}
      {moreError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{dealInteractionErrorState(moreError).message}<button type="button" className="ml-2 font-semibold underline" onClick={() => void loadMore()}>Tentar novamente</button></p>}
    </>}
  </section>;
}
