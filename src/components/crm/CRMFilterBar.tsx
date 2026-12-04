import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  X,
  Calendar,
  User,
  Tag as TagIcon,
  Flame,
  Kanban as KanbanIcon,
  List,
  Plus,
  SlidersHorizontal,
  Columns3,
  ArrowUpDown,
  ChevronDown,
} from "lucide-react";
import { CRMTag } from "../../types";
import { CRMActionMenu } from "./CRMActionMenu";

export type DateFilterPreset = "todas" | "semana" | "proximos30" | "personalizado";

interface CRMFilterBarProps {
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  selectedSalesperson: string;
  setSelectedSalesperson: (val: string) => void;
  datePreset: DateFilterPreset;
  setDatePreset: (val: DateFilterPreset) => void;
  customStartDate: string;
  setCustomStartDate: (val: string) => void;
  customEndDate: string;
  setCustomEndDate: (val: string) => void;
  selectedPriority: string;
  setSelectedPriority: (val: string) => void;
  selectedTag: string;
  setSelectedTag: (val: string) => void;
  availableTags: CRMTag[];
  dealsCount: number;
  totalDealsCount: number;
  viewMode: "kanban" | "lista";
  setViewMode: (val: "kanban" | "lista") => void;
  onOpenNewDealModal: () => void;
  onOpenTagManagerModal: () => void;
  onOpenColumnManagerModal: () => void;
  onOpenImportExportModal: () => void;
  onResetFilters: () => void;
  activeFiltersCount: number;
  salespeopleList: string[];
}

const formatDate = (value: string) => {
  if (!value) return "";
  return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR");
};

export const CRMFilterBar: React.FC<CRMFilterBarProps> = (props) => {
  const {
    searchQuery, setSearchQuery, selectedSalesperson, setSelectedSalesperson,
    datePreset, setDatePreset, customStartDate, setCustomStartDate,
    customEndDate, setCustomEndDate, selectedPriority, setSelectedPriority,
    selectedTag, setSelectedTag, availableTags, dealsCount, totalDealsCount,
    viewMode, setViewMode, onOpenNewDealModal, onOpenTagManagerModal,
    onOpenColumnManagerModal, onOpenImportExportModal, onResetFilters,
    activeFiltersCount, salespeopleList,
  } = props;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!filtersRef.current?.contains(event.target as Node)) setFiltersOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFiltersOpen(false);
        filtersTriggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [filtersOpen]);

  const clearSalesperson = () => setSelectedSalesperson("todos");
  const clearDate = () => {
    setDatePreset("todas");
    setCustomStartDate("");
    setCustomEndDate("");
  };
  const clearPriority = () => setSelectedPriority("todas");
  const clearTag = () => setSelectedTag("todas");
  const dateLabel = datePreset === "semana"
    ? "Próximos 7 dias"
    : datePreset === "proximos30"
      ? "Próximos 30 dias"
      : datePreset === "personalizado"
        ? [customStartDate && formatDate(customStartDate), customEndDate && formatDate(customEndDate)].filter(Boolean).join(" – ") || "Período personalizado"
        : "";

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <button type="button" disabled aria-disabled="true" aria-label="Funil Comercial, único funil disponível" className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 disabled:opacity-100">
            <span className="text-xs text-slate-500">Funil:</span>
            <span>Comercial</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span className="sr-only">Único funil disponível</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewDealModal}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#00a83e] px-3.5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo negócio</span>
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Buscar negócios, clientes e fazendas"
              placeholder="Buscar negócios, clientes, fazendas..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="w-full rounded-xl border border-slate-200/90 bg-slate-50 py-2.5 pl-10 pr-9 text-xs font-medium text-slate-800 transition-all placeholder:text-slate-400 hover:bg-slate-100/80 focus:border-[#00a83e] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00a83e]/20"
            />
            {searchQuery && (
              <button type="button" aria-label="Limpar busca" onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative" ref={filtersRef}>
              <button
                ref={filtersTriggerRef}
                type="button"
                aria-expanded={filtersOpen}
                aria-haspopup="dialog"
                onClick={() => setFiltersOpen((open) => !open)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e] ${filtersOpen || activeFiltersCount ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filtros</span>
                {activeFiltersCount > 0 && <span className="rounded-full bg-[#00a83e] px-1.5 py-0.5 text-[10px] text-white">{activeFiltersCount}</span>}
              </button>
              {filtersOpen && (
                <div role="dialog" aria-label="Filtros de negócios" className="absolute left-0 top-full z-30 mt-2 w-[min(21rem,calc(100vw-2rem))] space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:left-auto sm:right-0">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="text-sm font-bold text-slate-900">Filtrar negócios</h3>
                    <button type="button" aria-label="Fechar filtros" onClick={() => setFiltersOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]"><X className="h-4 w-4" /></button>
                  </div>
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600"><User className="h-3.5 w-3.5" />Responsável</span>
                    <select value={selectedSalesperson} onChange={(event) => setSelectedSalesperson(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00a83e]/30">
                      <option value="todos">Todos os vendedores</option>
                      {salespeopleList.map((person) => <option key={person} value={person}>{person}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600"><Calendar className="h-3.5 w-3.5" />Previsão de fechamento</span>
                    <select value={datePreset} onChange={(event) => setDatePreset(event.target.value as DateFilterPreset)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00a83e]/30">
                      <option value="todas">Todas</option>
                      <option value="semana">Próximos 7 dias</option>
                      <option value="proximos30">Próximos 30 dias</option>
                      <option value="personalizado">Período personalizado</option>
                    </select>
                  </label>
                  {datePreset === "personalizado" && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-[10px] font-bold text-slate-500"><span>De</span><input aria-label="Data inicial" type="date" value={customStartDate} onChange={(event) => setCustomStartDate(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700" /></label>
                      <label className="space-y-1 text-[10px] font-bold text-slate-500"><span>Até</span><input aria-label="Data final" type="date" value={customEndDate} onChange={(event) => setCustomEndDate(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700" /></label>
                    </div>
                  )}
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600"><Flame className="h-3.5 w-3.5" />Prioridade</span>
                    <select value={selectedPriority} onChange={(event) => setSelectedPriority(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00a83e]/30">
                      <option value="todas">Todas</option><option value="alta">Alta</option><option value="média">Média</option><option value="baixa">Baixa</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600"><TagIcon className="h-3.5 w-3.5" />Tags</span>
                    <select value={selectedTag} onChange={(event) => setSelectedTag(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00a83e]/30">
                      <option value="todas">Todas</option>{availableTags.map((tag) => <option key={tag.id} value={tag.name}>{tag.name}</option>)}
                    </select>
                  </label>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-[11px] font-medium text-slate-500">Aplicação imediata</span>
                    <button type="button" onClick={onResetFilters} className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">Limpar filtros</button>
                  </div>
                </div>
              )}
            </div>

            <div role="group" aria-label="Modo de visualização" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200/70 bg-slate-100/90 p-1 text-xs">
              <button type="button" aria-pressed={viewMode === "kanban"} onClick={() => setViewMode("kanban")} className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-bold transition-colors sm:px-3 ${viewMode === "kanban" ? "bg-white text-[#00a83e] shadow-xs" : "text-slate-500 hover:text-slate-800"}`}><KanbanIcon className="h-3.5 w-3.5" /><span className="hidden sm:inline">Kanban</span></button>
              <button type="button" aria-pressed={viewMode === "lista"} onClick={() => setViewMode("lista")} className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-bold transition-colors sm:px-3 ${viewMode === "lista" ? "bg-white text-[#00a83e] shadow-xs" : "text-slate-500 hover:text-slate-800"}`}><List className="h-3.5 w-3.5" /><span className="hidden sm:inline">Lista</span></button>
            </div>

            <CRMActionMenu
              label="Mais ações do funil"
              items={[
                { label: "Gerenciar colunas", icon: <Columns3 className="h-3.5 w-3.5" />, onSelect: onOpenColumnManagerModal },
                { label: "Gerenciar tags", icon: <TagIcon className="h-3.5 w-3.5" />, onSelect: onOpenTagManagerModal },
                { label: "Importar ou exportar", icon: <ArrowUpDown className="h-3.5 w-3.5" />, onSelect: onOpenImportExportModal },
              ]}
            />
          </div>
        </div>

        {activeFiltersCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5" aria-label="Filtros ativos">
            {selectedSalesperson !== "todos" && <FilterChip label={selectedSalesperson} onRemove={clearSalesperson} />}
            {datePreset !== "todas" && <FilterChip label={dateLabel} onRemove={clearDate} />}
            {selectedPriority !== "todas" && <FilterChip label={`${selectedPriority[0].toUpperCase()}${selectedPriority.slice(1)} prioridade`} onRemove={clearPriority} />}
            {selectedTag !== "todas" && <FilterChip label={selectedTag} onRemove={clearTag} />}
          </div>
        )}

        <div className="text-right text-[11px] font-medium text-slate-500" aria-live="polite">
          {dealsCount} de {totalDealsCount} negócios
        </div>
      </div>
    </div>
  );
};

const FilterChip: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50 py-1 pl-2.5 pr-1 text-[11px] font-semibold text-emerald-800">
    <span className="truncate">{label}</span>
    <button type="button" aria-label={`Remover filtro ${label}`} onClick={onRemove} className="rounded-full p-0.5 text-emerald-700 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]"><X className="h-3 w-3" /></button>
  </span>
);
