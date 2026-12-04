import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Flame,
  User,
  MapPin,
  ChevronRight,
  ChevronLeft,
  Move,
  ArrowDown,
  Plus,
  Trash2,
  Pencil,
  Eye,
  Share2,
  Phone,
} from "lucide-react";
import { CRMDeal, CRMColumn, CRMTag, CRMStage, Salesperson } from "../../types";
import { formatBRL } from "../../data/crmData";
import { openDealInWhatsApp, copyDealShareLink } from "../../utils/crmShare";
import { CRMActionMenu } from "./CRMActionMenu";

interface CRMKanbanViewProps {
  columns: CRMColumn[];
  deals: CRMDeal[];
  availableTags: CRMTag[];
  salespeople?: Salesperson[];
  onOpenDealDetail: (deal: CRMDeal, startEditing?: boolean) => void;
  onAdvanceStage: (dealId: string) => void;
  onDeleteDeal: (dealId: string) => void;
  onSetStage: (dealId: string, stage: CRMStage) => void;
  onOpenAddColumnModal: () => void;
  onOpenNewDealModalWithStage?: (stageKey: string) => void;
  onOpenShareModal?: (deal: CRMDeal) => void;
  onShowToast?: (msg: string) => void;
}

export const CRMKanbanView: React.FC<CRMKanbanViewProps> = ({
  columns,
  deals,
  availableTags,
  salespeople,
  onOpenDealDetail,
  onAdvanceStage,
  onDeleteDeal,
  onSetStage,
  onOpenAddColumnModal,
  onOpenNewDealModalWithStage,
  onOpenShareModal,
  onShowToast,
}) => {
  const kanbanScrollRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);

  // Drag & drop state
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const dragJustEndedRef = useRef(false);

  // Mouse pan navigation
  const handleKanbanMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("select") ||
      target.closest("[data-card-item='true']") ||
      target.closest("[data-no-pan='true']")
    ) {
      return;
    }

    setIsPanning(true);
    if (kanbanScrollRef.current) {
      setStartX(e.pageX - kanbanScrollRef.current.offsetLeft);
      setStartY(e.pageY - kanbanScrollRef.current.offsetTop);
      setScrollLeft(kanbanScrollRef.current.scrollLeft);
      setScrollTop(kanbanScrollRef.current.scrollTop);
    }
  };

  const handleKanbanMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || !kanbanScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - kanbanScrollRef.current.offsetLeft;
    const y = e.pageY - kanbanScrollRef.current.offsetTop;
    const walkX = (x - startX) * 1.5;
    const walkY = (y - startY) * 1.5;
    kanbanScrollRef.current.scrollLeft = scrollLeft - walkX;
    kanbanScrollRef.current.scrollTop = scrollTop - walkY;
  };

  const handleKanbanMouseUp = () => {
    setIsPanning(false);
  };

  const handleScrollKanban = (direction: "left" | "right") => {
    if (kanbanScrollRef.current) {
      const scrollAmount = 400;
      kanbanScrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  // Drag Handlers
  const handleCardDragStart = (e: React.DragEvent, deal: CRMDeal) => {
    if ((e.target as HTMLElement).closest("button, [data-no-drag='true']")) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    setDraggedDealId(deal.id);
    e.dataTransfer.setData("text/plain", deal.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleCardDragEnd = () => {
    dragJustEndedRef.current = true;
    setTimeout(() => {
      dragJustEndedRef.current = false;
    }, 200);
    setDraggedDealId(null);
    setDragOverStage(null);
  };

  const handleColumnDragOver = (e: React.DragEvent, stageKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stageKey) {
      setDragOverStage(stageKey);
    }
  };

  const handleColumnDrop = (e: React.DragEvent, stageKey: string) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData("text/plain") || draggedDealId;
    if (dealId) {
      onSetStage(dealId, stageKey);
    }
    setDraggedDealId(null);
    setDragOverStage(null);
  };

  return (
    <div className="space-y-2.5 font-sans">
      {/* Barra de Auxílio à Navegação Ampla */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-1 text-xs text-slate-500">
        <div className="flex items-center space-x-2 bg-slate-100/90 px-3.5 py-1.5 rounded-xl border border-slate-200/70 font-medium">
          <Move className="w-3.5 h-3.5 text-[#00a83e] shrink-0" />
          <span>
            <strong>Navegação Ampla:</strong> Clique e segure no fundo da tela para arrastar o quadro lateralmente.
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
            Arraste os cards para mover entre as fases
          </span>
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() => handleScrollKanban("left")}
              className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors shadow-2xs cursor-pointer"
              title="Rolar para a esquerda"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleScrollKanban("right")}
              className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors shadow-2xs cursor-pointer"
              title="Rolar para a direita"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Seletor Rápido de Colunas no Mobile */}
      <div className="sm:hidden flex items-center space-x-1.5 overflow-x-auto pb-1.5 px-0.5 scrollbar-none">
        {columns.map((col, idx) => {
          const colDeals = deals.filter((d) => d.stage === col.key);
          return (
            <button
              key={col.id || col.key}
              type="button"
              onClick={() => {
                if (kanbanScrollRef.current) {
                  kanbanScrollRef.current.scrollTo({
                    left: idx * 320,
                    behavior: 'smooth',
                  });
                }
              }}
              className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs text-xs font-bold text-slate-700 flex items-center space-x-1.5 active:scale-95 transition-transform"
            >
              <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
              <span className="truncate max-w-[100px]">{col.label}</span>
              <span className="text-[10px] font-black bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded-full">
                {colDeals.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Canvas Scroll com Panning */}
      <div
        ref={kanbanScrollRef}
        onMouseDown={handleKanbanMouseDown}
        onMouseMove={handleKanbanMouseMove}
        onMouseUp={handleKanbanMouseUp}
        onMouseLeave={handleKanbanMouseUp}
        className={`overflow-x-auto pb-8 pt-1 select-none transition-colors ${
          isPanning ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ scrollBehavior: isPanning ? "auto" : "smooth" }}
      >
        <div
          className="flex items-start space-x-3.5 sm:space-x-5 px-1"
          style={{ minWidth: `${Math.max(columns.length * 320 + 200, 1000)}px` }}
        >
          {columns.map((column, colIndex) => {
            const colDeals = deals.filter((d) => d.stage === column.key);
            const colSum = colDeals.reduce((acc, cur) => acc + cur.value, 0);
            const isColumnOver = dragOverStage === column.key && draggedDealId !== null;

            return (
              <div
                key={column.id || column.key}
                onDragOver={(e) => handleColumnDragOver(e, column.key)}
                onDrop={(e) => handleColumnDrop(e, column.key)}
                className={`w-[295px] sm:w-[380px] shrink-0 rounded-3xl border transition-all flex flex-col max-h-[820px] ${
                  isColumnOver
                    ? "bg-emerald-50/70 border-[#00a83e] ring-2 ring-[#00a83e]/30 shadow-lg scale-[1.01]"
                    : "bg-slate-100/70 border-slate-200/80 shadow-2xs"
                }`}
              >
                {/* Topo da Coluna */}
                <div className="rounded-t-3xl border-b border-slate-200/80 bg-white px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${column.dotColor}`} />
                      <h4 className="truncate text-xs font-extrabold uppercase tracking-wide text-slate-800">{column.label}</h4>
                    </div>
                    {onOpenNewDealModalWithStage && (
                      <button type="button" data-no-pan="true" onClick={() => onOpenNewDealModalWithStage(column.key)} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-50 hover:text-[#00a83e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]" title={`Adicionar negócio em ${column.label}`} aria-label={`Adicionar negócio em ${column.label}`}>
                        <Plus className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 pl-[18px] text-[11px] font-medium text-slate-500">
                    {colDeals.length} {colDeals.length === 1 ? "negócio" : "negócios"} <span className="px-0.5 text-slate-300">·</span> <span className="font-bold text-slate-700">{formatBRL(colSum)}</span>
                  </div>
                </div>

                {/* Drop Placeholder */}
                {isColumnOver && (
                  <div className="m-3 p-3.5 border-2 border-dashed border-[#00a83e] bg-emerald-50 rounded-2xl text-center text-xs font-black text-[#00a83e] flex items-center justify-center space-x-2 animate-pulse shadow-xs">
                    <ArrowDown className="w-4 h-4 animate-bounce" />
                    <span>Soltar oportunidade em {column.label}</span>
                  </div>
                )}

                {/* Lista de Cards da Coluna */}
                <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto flex-1 min-h-[440px]">
                  {colDeals.length === 0 && !isColumnOver ? (
                    <div className="py-16 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl font-medium bg-white/40">
                      Nenhum negócio nesta fase.
                      <div className="text-[11px] text-slate-400 mt-1">
                        Arraste uma oportunidade para cá
                      </div>
                    </div>
                  ) : (
                    colDeals.map((deal) => {
                      const shownTags = (deal.tags || []).slice(0, 2);
                      const hiddenTagsCount = Math.max((deal.tags || []).length - shownTags.length, 0);
                      const initials = deal.salespersonName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
                      const nextStage = columns[colIndex + 1];
                      return (
                      <motion.div
                        key={deal.id}
                        layout
                        data-card-item="true"
                        draggable
                        onClick={() => { if (!dragJustEndedRef.current) onOpenDealDetail(deal); }}
                        onDragStart={(event) => handleCardDragStart(event as unknown as React.DragEvent, deal)}
                        onDragEnd={handleCardDragEnd}
                        className={`relative flex cursor-grab select-none flex-col overflow-visible rounded-2xl border bg-white shadow-xs transition-all hover:border-emerald-300 hover:shadow-md active:cursor-grabbing ${
                          draggedDealId === deal.id
                            ? "opacity-35 scale-[0.98] border-dashed border-[#00a83e] ring-2 ring-[#00a83e]/20"
                            : "border-slate-200/90"
                        }`}
                      >
                        <div className="p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <button type="button" onClick={(event) => { event.stopPropagation(); onOpenDealDetail(deal); }} className="line-clamp-2 min-w-0 flex-1 cursor-pointer text-left text-sm font-extrabold leading-snug tracking-tight text-slate-900 hover:text-[#00a83e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a83e]">{deal.title}</button>
                            <CRMActionMenu
                              label={`Ações do negócio ${deal.title}`}
                              items={[
                                { label: "Abrir detalhes", icon: <Eye className="h-3.5 w-3.5" />, onSelect: () => onOpenDealDetail(deal) },
                                { label: "Editar negócio", icon: <Pencil className="h-3.5 w-3.5" />, onSelect: () => onOpenDealDetail(deal, true) },
                                { label: "Abrir WhatsApp", icon: <Phone className="h-3.5 w-3.5" />, onSelect: () => openDealInWhatsApp(deal, salespeople, onShowToast) },
                                { label: "Compartilhar negócio", icon: <Share2 className="h-3.5 w-3.5" />, onSelect: () => onOpenShareModal ? onOpenShareModal(deal) : copyDealShareLink(deal, onShowToast) },
                                ...(nextStage ? [{ label: `Avançar para ${nextStage.label}`, icon: <ChevronRight className="h-3.5 w-3.5" />, onSelect: () => onAdvanceStage(deal.id) }] : []),
                                { label: "Excluir negócio", icon: <Trash2 className="h-3.5 w-3.5" />, destructive: true, onSelect: () => onDeleteDeal(deal.id) },
                              ]}
                            />
                          </div>
                          <div className="mt-1 font-semibold text-slate-700">{deal.clientName}</div>
                          {(deal.farmName || deal.cityState) && (
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{[deal.farmName, deal.cityState].filter(Boolean).join(" · ")}</span>
                            </div>
                          )}
                          <div className="mt-3 flex min-h-5 flex-wrap items-center gap-1">
                            {deal.priority === "alta" && <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"><Flame className="h-3 w-3" />Alta</span>}
                            {shownTags.map((tagName) => {
                              const tag = availableTags.find((item) => item.name === tagName);
                              return <span key={tagName} className={`max-w-[135px] truncate rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${tag?.bgClass || "bg-slate-50"} ${tag?.textClass || "text-slate-600"} ${tag?.borderClass || "border-slate-200"}`}>{tagName}</span>;
                            })}
                            {hiddenTagsCount > 0 && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">+{hiddenTagsCount}</span>}
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2 border-t border-slate-100 pt-2.5">
                            <span className="text-base font-black tracking-tight text-slate-900">{formatBRL(deal.value)}</span>
                            <span className="inline-flex max-w-[55%] items-center gap-1.5 truncate text-[11px] font-semibold text-slate-600" title={deal.salespersonName}>
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[9px] font-extrabold text-emerald-700">{initials}</span>
                              <span className="truncate">{deal.salespersonName}</span>
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    );})
                  )}
                </div>
              </div>
            );
          })}

          {/* Card Final: Adicionar Nova Coluna */}
          <div
            onClick={onOpenAddColumnModal}
            className="w-[280px] shrink-0 rounded-3xl border-2 border-dashed border-slate-300 hover:border-[#00a83e] bg-slate-50/50 hover:bg-emerald-50/30 transition-all p-6 flex flex-col items-center justify-center text-center cursor-pointer min-h-[400px] group"
          >
            <div className="w-12 h-12 rounded-2xl bg-white group-hover:bg-[#00a83e] text-slate-400 group-hover:text-white flex items-center justify-center transition-all shadow-xs mb-3">
              <Plus className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-black text-slate-700 group-hover:text-[#00a83e]">
              Adicionar Nova Coluna
            </h4>
            <p className="text-xs text-slate-400 mt-1 max-w-[200px]">
              Insira uma nova fase customizada no seu pipeline
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
