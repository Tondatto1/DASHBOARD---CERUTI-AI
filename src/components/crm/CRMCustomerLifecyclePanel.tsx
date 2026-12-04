import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Archive, RotateCcw, Users } from "lucide-react";
import { ApiError } from "../../auth/api";
import type { TeamMember } from "../../dashboard/team";
import type { CrmCustomer } from "../../dashboard/crm/api";
import type { createCrmClient } from "../../dashboard/crm/api";
import { CRMCustomerOwnerCombobox } from "./CRMCustomerOwnerCombobox";
import { CRMPortal } from "./CRMPortal";
import { formatFullName } from "../../dashboard/user-name";

type Client = ReturnType<typeof createCrmClient>;
const button = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50";

export function customerLifecycleErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "Não foi possível concluir a operação. Tente novamente.";
  if (error.code === "CRM_CUSTOMER_HAS_OPEN_DEALS") {
    const details = error.details && typeof error.details === "object" ? error.details as { openDeals?: unknown } : {};
    const deals = Array.isArray(details.openDeals) ? details.openDeals : [];
    const titles = deals.map((item) => item && typeof item === "object" && "title" in item ? String(item.title) : "Negócio em aberto");
    return titles.length
      ? `Este cliente tem negócios em aberto e não pode ser arquivado: ${titles.join(", ")}.`
      : "Este cliente tem negócios em aberto. Feche ou resolva esses negócios antes de arquivá-lo.";
  }
  if (error.status === 403) return "Seu perfil não tem permissão para esta operação.";
  if (error.status === 404) return "O cliente ou responsável não está disponível nesta organização.";
  if (error.status === 409) return "O cadastro foi atualizado por outra pessoa. Atualize a tela e tente novamente.";
  return error.message || "Não foi possível concluir a operação. Tente novamente.";
}

const criterionLabels = { document: "Documento", email: "E-mail", phone: "Telefone" } as const;

export function CRMCustomerDuplicateMatches({ items, onOpenCustomer, ownerName }: {
  items: Array<{ customer: { id: string; displayName: string; ownerMembershipId: string | null; archivedAt: string | null }; matchedBy: Array<"document" | "email" | "phone"> }>;
  onOpenCustomer: (id: string) => void;
  ownerName?: (membershipId: string | null) => string | null;
}) {
  if (!items.length) return null;
  return <section className="rounded-xl border border-slate-100 bg-slate-50/70 p-3" aria-label="Cadastros semelhantes">
    <h3 className="text-sm font-semibold text-slate-800">Encontramos cadastros semelhantes</h3>
    <p className="mt-1 text-xs text-slate-500">Confira os dados antes de decidir. Uma correspondência não confirma que se trata da mesma pessoa ou empresa.</p>
    <ul className="mt-2 space-y-2">{items.map(({ customer: candidate, matchedBy }) => <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
      <div className="min-w-0"><button type="button" className="text-left text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600" onClick={() => onOpenCustomer(candidate.id)}>{candidate.displayName}{candidate.archivedAt && <span className="ml-2 text-xs font-medium text-amber-700">Arquivado</span>}</button>{ownerName?.(candidate.ownerMembershipId) && <p className="mt-0.5 text-xs text-slate-500">Responsável: {formatFullName(ownerName(candidate.ownerMembershipId))}</p>}</div>
      {matchedBy.length > 0 && <span className="text-xs text-slate-500">Dados correspondentes: {matchedBy.map((criterion) => criterionLabels[criterion]).join(", ")}</span>}
    </li>)}</ul>
  </section>;
}

export function CRMCustomerLifecyclePanel({ customer, client, isOwner, archivedView, team, teamLoading = false, teamError = "", onChanged, onOpenCustomer }: {
  customer: CrmCustomer; client: Client; isOwner: boolean; archivedView: boolean; team: TeamMember[];
  teamLoading?: boolean; teamError?: string;
  onChanged: (change: "assigned" | "archived" | "restored") => Promise<void>; onOpenCustomer: (id: string) => void;
}) {
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [ownerMembershipId, setOwnerMembershipId] = useState(customer.ownerMembershipId ?? "");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [duplicateItems, setDuplicateItems] = useState<Array<{ customer: { id: string; displayName: string; ownerMembershipId: string | null; archivedAt: string | null }; matchedBy: Array<"document" | "email" | "phone"> }>>([]);
  const [duplicateState, setDuplicateState] = useState<"loading" | "loaded" | "error">("loading");
  const duplicateRequestRef = useRef(0);

  useEffect(() => {
    setOwnerMembershipId(customer.ownerMembershipId ?? "");
    setError(""); setNotice("");
    const requestId = ++duplicateRequestRef.current;
    setDuplicateState("loading"); setDuplicateItems([]);
    void client.possibleCustomerDuplicates(customer.id, archivedView ? { includeArchived: true } : {})
      .then((result) => { if (requestId === duplicateRequestRef.current) { setDuplicateItems(result.items); setDuplicateState("loaded"); } })
      .catch(() => { if (requestId === duplicateRequestRef.current) setDuplicateState("error"); });
    return () => { duplicateRequestRef.current++; };
  }, [client, customer.id, customer.ownerMembershipId, archivedView]);

  const assign = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await client.assignCustomerOwner(customer.id, { ownerMembershipId: ownerMembershipId || null, expectedVersion: customer.version });
      setAssignmentOpen(false); setNotice("Responsável atualizado."); await onChanged("assigned");
    } catch (cause) { setError(customerLifecycleErrorMessage(cause)); }
    finally { setBusy(false); }
  };

  const archive = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await client.archiveCustomer(customer.id, customer.version);
      setArchiveOpen(false); setNotice("Cliente arquivado."); await onChanged("archived");
    } catch (cause) { setError(customerLifecycleErrorMessage(cause)); }
    finally { setBusy(false); }
  };

  const restore = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await client.restoreCustomer(customer.id, customer.version);
      setNotice("Cliente restaurado."); await onChanged("restored");
    } catch (cause) { setError(customerLifecycleErrorMessage(cause)); }
    finally { setBusy(false); }
  };

  return <section className="mt-4 space-y-3 border-t border-slate-100 pt-4" aria-label="Ciclo de vida do cliente">
    <div className="flex flex-wrap items-center gap-2">
      {customer.archivedAt && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Cliente arquivado</span>}
      {isOwner && !customer.archivedAt && !archivedView && <>
        <button type="button" className={button} onClick={() => { setAssignmentOpen((open) => !open); setError(""); }}><Users size={14} />Atribuir responsável</button>
        <button type="button" className={button} onClick={() => { setArchiveOpen(true); setError(""); }}><Archive size={14} />Arquivar cliente</button>
      </>}
      {isOwner && customer.archivedAt && <button type="button" className={primary} disabled={busy} onClick={() => void restore()}><RotateCcw size={14} />Restaurar cliente</button>}
    </div>

    {assignmentOpen && isOwner && <div className="grid max-w-xl gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <CRMCustomerOwnerCombobox team={team} value={ownerMembershipId} onChange={setOwnerMembershipId} loading={teamLoading} error={teamError} />
      <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={() => { setAssignmentOpen(false); setOwnerMembershipId(customer.ownerMembershipId ?? ""); }}>Cancelar</button><button type="button" className={primary} disabled={busy || ownerMembershipId === (customer.ownerMembershipId ?? "") || teamLoading || Boolean(teamError)} onClick={() => void assign()}>{busy ? "Salvando responsável…" : "Salvar responsável"}</button></div>
      <p className="text-[11px] text-slate-500">A alteração do responsável não transfere automaticamente contatos nem negócios vinculados.</p>
    </div>}

    {notice && <p role="status" className="text-xs font-medium text-emerald-700">{notice}</p>}
    {error && <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</p>}

    {duplicateState === "loading" && <p role="status" className="text-xs text-slate-500">Verificando registros semelhantes…</p>}
    {duplicateState === "error" && <p role="status" className="text-xs text-slate-500">Não foi possível carregar registros semelhantes.</p>}
    {duplicateState === "loaded" && <CRMCustomerDuplicateMatches items={duplicateItems} onOpenCustomer={onOpenCustomer} ownerName={isOwner ? (membershipId) => team.find((member) => member.membershipId === membershipId)?.name ?? null : undefined} />}

    {archiveOpen && <CRMPortal><div className="fixed inset-0 z-[var(--layer-popover)] flex items-center justify-center bg-slate-950/40 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby={`archive-customer-${customer.id}`} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
      <h2 id={`archive-customer-${customer.id}`} className="text-base font-bold text-slate-900">Arquivar {customer.displayName}?</h2>
      <p className="mt-2 text-sm text-slate-600">O cliente será arquivado sem apagar o histórico. Negócios ganhos e perdidos mantêm o vínculo e os valores. Clientes com negócios em aberto não podem ser arquivados; resolva esses negócios antes de continuar.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" className={button} disabled={busy} onClick={() => setArchiveOpen(false)}>Cancelar</button><button type="button" className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50" disabled={busy} onClick={() => void archive()}>{busy ? "Arquivando…" : "Confirmar arquivamento"}</button></div>
    </section></div></CRMPortal>}
  </section>;
}
