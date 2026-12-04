import React from "react";
import { CalendarClock, CircleAlert, Minus } from "lucide-react";

export type CRMActivityState = "overdue" | "today" | "scheduled" | "none";

interface CRMActivityStatusProps {
  state: CRMActivityState;
  activity?: string;
  dateTime?: string;
}

const statePresentation: Record<CRMActivityState, { icon: React.ReactNode; className: string; label: string }> = {
  overdue: { icon: <CircleAlert className="h-3.5 w-3.5" />, className: "text-rose-700", label: "Atividade atrasada" },
  today: { icon: <CircleAlert className="h-3.5 w-3.5" />, className: "text-amber-700", label: "Hoje" },
  scheduled: { icon: <CalendarClock className="h-3.5 w-3.5" />, className: "text-slate-600", label: "Agendada" },
  none: { icon: <Minus className="h-3.5 w-3.5" />, className: "text-slate-500", label: "Sem próxima atividade" },
};

export const CRMActivityStatus: React.FC<CRMActivityStatusProps> = ({ state, activity, dateTime }) => {
  const presentation = statePresentation[state];
  const label = state === "overdue"
    ? `Atividade atrasada${activity ? ` · ${activity}` : ""}`
    : state === "today"
      ? `${activity || "Atividade"} hoje${dateTime ? ` · ${dateTime}` : ""}`
      : state === "scheduled"
        ? [activity, dateTime || "Agendada"].filter(Boolean).join(" · ")
        : presentation.label;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${presentation.className}`}>
      {presentation.icon}
      <span>{label}</span>
    </span>
  );
};
