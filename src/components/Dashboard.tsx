import React, { useEffect, useRef, useState } from "react";
import {
  LogOut,
  Plus,
  Trash2,
  Bot,
  Activity,
  Users,
  X,
  Smartphone,
  MessageSquare,
  LayoutDashboard,
  MoreVertical,
  Pencil,
  Clock,
  Phone,
  Search,
  Calendar,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  CreditCard,
  MessageCircle,
  Mail,
  Menu,
  LockKeyhole,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Salesperson } from "../types";
import { Logo } from "./Logo";
import Prism from "./Prism";
import { Overview } from "./Overview";
const SellerMonitoring = React.lazy(() => import("./SellerMonitoring").then((module) => ({ default: module.SellerMonitoring })));
const CalendarView = React.lazy(() => import("./CalendarView").then((module) => ({ default: module.CalendarView })));
const CRMServerView = React.lazy(() => import("./crm/CRMServerView").then((module) => ({ default: module.CRMServerView })));
import { PlansView } from "./PlansView";
import { AdditionalLicensePurchaseDialog } from "./AdditionalLicensePurchaseDialog";
import { TeamAccessPanel } from "./TeamAccessPanel";
import { SellerTeamPanel } from "./SellerTeamPanel";
import { DashboardModal } from "./DashboardModal";
import { CommercialFeatureGate } from "./CommercialFeatureGate";
import { getDashboardOverview, type DashboardOverview, type DashboardOverviewSelection, type DashboardSession } from "../auth/api";
import { dashboardSidebarIdentity, whatsappStatusLabel } from "../auth/session";
import { overviewErrorState } from "../dashboard/overview";
import { capacityDisplayState } from "../dashboard/capacity";
import { handleDialogKeydown, restoreOpenerFocus } from "../dashboard/team-interactions";
import { createDashboardEventStream, dispatchDashboardSseEvent, invalidateDashboardQueries, subscribeDashboardInvalidation } from "../dashboard/events";
import { dashboardKeys, dashboardKeysInclude } from "../dashboard/keys";
import { dashboardDataCache } from "../dashboard/cache";
import { formatPhoneE164 } from "../dashboard/phone-format";
import { formatFullName, getInitials } from "../dashboard/user-name";
import type { DashboardMonitoringPeriod } from "../dashboard/monitoring";
import { commercialFeatureNavigation, resolveCommercialFeatureClick, type CommercialFeatureNavigationItem } from "../dashboard/commercial-features";
import { canAccessDashboardTab, dashboardTabQueryValue, initialDashboardTab, initialRestrictedDashboardTab } from "../dashboard/navigation";
import { isOrganizationOwner } from "../dashboard/role-scope";
import { isSeatExpansionFeatureEnabled } from "../dashboard/additional-license-purchase";
import { parseOAuthCallback } from "../calendar/oauth-callback";
import type { OAuthCallbackResult } from "../calendar/oauth-callback";
import { canLoadDashboardOperationalData, dashboardAccessDisposition, restrictDashboardNavigation } from "../dashboard/recovery-access";
import { RestrictedDashboard, RestrictedDashboardContent } from "./RestrictedDashboard";

const COUNTRIES = [
  { code: "+55", flag: "br", name: "Brasil" },
  { code: "+1", flag: "us", name: "Estados Unidos" },
  { code: "+351", flag: "pt", name: "Portugal" },
  { code: "+44", flag: "gb", name: "Reino Unido" },
  { code: "+34", flag: "es", name: "Espanha" },
  { code: "+54", flag: "ar", name: "Argentina" },
  { code: "+56", flag: "cl", name: "Chile" },
  { code: "+52", flag: "mx", name: "México" },
  { code: "+57", flag: "co", name: "Colômbia" },
  { code: "+49", flag: "de", name: "Alemanha" },
  { code: "+33", flag: "fr", name: "França" },
  { code: "+39", flag: "it", name: "Itália" },
  { code: "+81", flag: "jp", name: "Japão" },
  { code: "+86", flag: "cn", name: "China" },
  { code: "+91", flag: "in", name: "Índia" },
  { code: "+7", flag: "ru", name: "Rússia" },
  { code: "+27", flag: "za", name: "África do Sul" },
  { code: "+61", flag: "au", name: "Austrália" },
  { code: "+64", flag: "nz", name: "Nova Zelândia" },
];

function useDelayedFetching(fetching: boolean, delayMs = 180) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!fetching) { setVisible(false); return undefined; }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, fetching]);
  return visible;
}

interface DashboardProps {
  accessToken: string;
  session: DashboardSession;
  onLogout: () => void;
  onRefreshSession: () => Promise<DashboardSession>;
  onInitialDashboardDataReady?: () => void;
  initialAgentCampoOAuthCallback?: OAuthCallbackResult;
}

export function Dashboard(props: DashboardProps) {
  const disposition = dashboardAccessDisposition(props.session.organization.dashboardAccessMode, props.session.organization.roles);
  useEffect(() => {
    if (disposition !== "operational") props.onInitialDashboardDataReady?.();
  }, [disposition, props.onInitialDashboardDataReady]);
  if (disposition === "denied") {
    return <RestrictedDashboard accessToken={props.accessToken} session={props.session} onLogout={props.onLogout} onRefreshSession={props.onRefreshSession} />;
  }
  return <DashboardExperience {...props} restrictedMode={disposition !== "operational"} />;
}

function DashboardExperience({ accessToken, session, onLogout, onRefreshSession, onInitialDashboardDataReady, initialAgentCampoOAuthCallback, restrictedMode = false }: DashboardProps & { restrictedMode?: boolean }) {
  const isOwner = isOrganizationOwner(session.organization.roles);
  const seatExpansionEnabled = isOwner && isSeatExpansionFeatureEnabled(import.meta.env as Record<string, string | undefined>);
  const dashboardRole = isOwner ? 'OWNER' : 'SELLER';
  const overviewScope = `${dashboardRole}:${session.organization.membershipId}`;
  const [salespeople, setSalespeople] = useState<Salesperson[]>([]);
  const [plansPeriod, setPlansPeriod] = useState<DashboardOverviewSelection>("7d");
  const [usagePeriod, setUsagePeriod] = useState<DashboardOverviewSelection>("7d");
  const [monitoringPeriod, setMonitoringPeriod] = useState<DashboardMonitoringPeriod>("7d");
  const [plansResult, setPlansResult] = useState<{ organizationId: string; scope: string; data: DashboardOverview } | null>(() => {
    const data = dashboardDataCache.getSnapshot<DashboardOverview>(dashboardKeys.overviewPlans(session.organization.id, '7d', overviewScope)).data;
    return data ? { organizationId: session.organization.id, scope: overviewScope, data } : null;
  });
  const [usageResult, setUsageResult] = useState<{ organizationId: string; scope: string; data: DashboardOverview } | null>(() => {
    const data = dashboardDataCache.getSnapshot<DashboardOverview>(dashboardKeys.overviewUsage(session.organization.id, '7d', overviewScope)).data;
    return data ? { organizationId: session.organization.id, scope: overviewScope, data } : null;
  });
  const [plansFetching, setPlansFetching] = useState(false);
  const [usageFetching, setUsageFetching] = useState(false);
  const [plansError, setPlansError] = useState<ReturnType<typeof overviewErrorState> | null>(null);
  const [usageError, setUsageError] = useState<ReturnType<typeof overviewErrorState> | null>(null);
  const [overviewReloadKey, setOverviewReloadKey] = useState(0);
  const initialOverviewResolved = useRef(false);
  const [newEmail, setNewEmail] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ceruti_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ceruti_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAdditionalLicenseDialogOpen, setIsAdditionalLicenseDialogOpen] = useState(false);
  const [isDDIDropdownOpen, setIsDDIDropdownOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDDI, setNewDDI] = useState("+55");
  const [newWhatsapp, setNewWhatsapp] = useState("");
  const [activeTab, setActiveTab] = useState<'visao-geral' | 'equipe' | 'monitoramento' | 'calendario' | 'crm' | 'planos'>(() =>
    typeof window === 'undefined' ? 'visao-geral' : restrictedMode
      ? initialRestrictedDashboardTab(window.location.search, session.organization.roles)
      : initialDashboardTab(window.location.search, session.organization.capabilities ?? {}, session.organization.roles));
  const lastUrlTabRef = useRef(activeTab);
  const [lockedFeature, setLockedFeature] = useState<CommercialFeatureNavigationItem | null>(null);
  const previousOrganizationIdRef = useRef(session.organization.id);
  useEffect(() => {
    if (session.organization.capabilities?.automaticScheduling === true) return;
    const callback = parseOAuthCallback(window.location.href);
    if (callback) window.history.replaceState(window.history.state, '', callback.cleanUrl);
  }, [session.organization.capabilities?.automaticScheduling, session.organization.id]);
  useEffect(() => {
    if (previousOrganizationIdRef.current === session.organization.id) return;
    previousOrganizationIdRef.current = session.organization.id;
    setLockedFeature(null);
    setIsAdditionalLicenseDialogOpen(false);
    if (activeTab === 'calendario' || activeTab === 'crm') setActiveTab('visao-geral');
  }, [activeTab, session.organization.id]);
  useEffect(() => {
    const handlePopState = () => {
      const nextTab = restrictedMode
        ? initialRestrictedDashboardTab(window.location.search, session.organization.roles)
        : initialDashboardTab(window.location.search, session.organization.capabilities ?? {}, session.organization.roles);
      lastUrlTabRef.current = nextTab;
      setLockedFeature(null);
      setActiveTab(nextTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [restrictedMode, session.organization.capabilities, session.organization.roles]);
  useEffect(() => {
    if (!canAccessDashboardTab(activeTab, session.organization.roles)) setActiveTab('visao-geral');
  }, [activeTab, session.organization.roles]);
  useEffect(() => {
    if (lastUrlTabRef.current === activeTab) return;
    lastUrlTabRef.current = activeTab;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', dashboardTabQueryValue(activeTab));
    if (activeTab !== 'crm') url.searchParams.delete('deal');
    window.history.pushState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [activeTab]);
  const previousTabRef = useRef(activeTab);
  const [historyModalPerson, setHistoryModalPerson] = useState<Salesperson | null>(null);
  const [openActionDropdownId, setOpenActionDropdownId] = useState<string | null>(null);
  const [editingWhatsappPerson, setEditingWhatsappPerson] = useState<Salesperson | null>(null);
  const [editingEmailPerson, setEditingEmailPerson] = useState<Salesperson | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [deletingPerson, setDeletingPerson] = useState<Salesperson | null>(null);
  const [editDDI, setEditDDI] = useState("+55");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [isEditDDIDropdownOpen, setIsEditDDIDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [teamAddRequest, setTeamAddRequest] = useState(0);
  const [consumedTeamAddRequest, setConsumedTeamAddRequest] = useState(0);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileDrawerOpener = useRef<HTMLElement | null>(null);
  const drawerWasOpen = useRef(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (activeTab !== 'equipe') setConsumedTeamAddRequest(teamAddRequest);
  }, [activeTab, teamAddRequest]);

  useEffect(() => {
    if (!isMobileDrawerOpen) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
    };
  }, [isMobileDrawerOpen]);

  useEffect(() => {
    if (isMobileDrawerOpen) {
      drawerWasOpen.current = true;
      const frame = requestAnimationFrame(() => {
        mobileDrawerRef.current?.querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])')?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
    if (drawerWasOpen.current) {
      drawerWasOpen.current = false;
      restoreOpenerFocus(mobileDrawerOpener.current);
      mobileDrawerOpener.current = null;
    }
    return undefined;
  }, [isMobileDrawerOpen]);

  useEffect(() => {
    if (restrictedMode) {
      setIsModalOpen(false);
      setIsDDIDropdownOpen(false);
      setEditingWhatsappPerson(null);
      setEditingEmailPerson(null);
      setDeletingPerson(null);
      setHistoryModalPerson(null);
      setLockedFeature(null);
      setOpenActionDropdownId(null);
    }
  }, [restrictedMode]);

  function openAdditionalLicensePurchase() {
    if (!seatExpansionEnabled) return;
    setIsAdditionalLicenseDialogOpen(true);
  }

  const filteredSalespeople = salespeople.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.whatsapp.toLowerCase().includes(q) ||
      (s.email && s.email.toLowerCase().includes(q))
    );
  });

  useEffect(() => {
    if (!canLoadDashboardOperationalData(session.organization.dashboardAccessMode)) return undefined;
    const organizationId = session.organization.id;
    const unsubscribe = subscribeDashboardInvalidation((event, keys) => {
      if (event.organizationId === organizationId && dashboardKeysInclude(keys, dashboardKeys.overview(organizationId))) {
        setOverviewReloadKey((value) => value + 1);
      }
    });
    const stream = createDashboardEventStream({
      accessToken,
      organizationId,
      onInvalidate: (event) => { dispatchDashboardSseEvent(organizationId, event); },
      onConnected: () => invalidateDashboardQueries(organizationId, ['overview', 'team', 'monitoring'], 'RECONNECTED'),
    });
    stream.start();
    return () => {
      unsubscribe();
      stream.close();
    };
  }, [accessToken, restrictedMode, session.organization.dashboardAccessMode, session.organization.id]);

  useEffect(() => {
    if (restrictedMode || !canLoadDashboardOperationalData(session.organization.dashboardAccessMode)) return undefined;
    if (activeTab !== 'visao-geral') return undefined;
    return dashboardDataCache.watch(dashboardKeys.overview(session.organization.id));
  }, [activeTab, restrictedMode, session.organization.dashboardAccessMode, session.organization.id]);

  useEffect(() => {
    if (restrictedMode || !canLoadDashboardOperationalData(session.organization.dashboardAccessMode)) {
      previousTabRef.current = activeTab;
      return;
    }
    if (activeTab === 'visao-geral' && previousTabRef.current !== 'visao-geral') {
      const organizationId = session.organization.id;
      if (dashboardDataCache.isStale(dashboardKeys.overviewPlans(organizationId, plansPeriod, overviewScope))
        || dashboardDataCache.isStale(dashboardKeys.overviewUsage(organizationId, usagePeriod, overviewScope))) {
        setOverviewReloadKey((value) => value + 1);
      }
    }
    previousTabRef.current = activeTab;
  }, [activeTab, overviewScope, plansPeriod, restrictedMode, session.organization.dashboardAccessMode, session.organization.id, usagePeriod]);

  useEffect(() => {
    if (restrictedMode || !canLoadDashboardOperationalData(session.organization.dashboardAccessMode)) {
      onInitialDashboardDataReady?.();
      return undefined;
    }
    let cancelled = false;
    const organizationId = session.organization.id;
    const key = dashboardKeys.overviewPlans(organizationId, plansPeriod, overviewScope);
    const cached = dashboardDataCache.getSnapshot<DashboardOverview>(key).data;
    if (cached) setPlansResult({ organizationId, scope: overviewScope, data: cached });
    setPlansError(null);
    setPlansFetching(dashboardDataCache.isStale(key));
    void dashboardDataCache.fetch(key, () => getDashboardOverview(accessToken, organizationId, plansPeriod, { role: dashboardRole, membershipId: session.organization.membershipId }), false,
      dashboardKeys.overviewRequest(organizationId, plansPeriod, overviewScope)).then((data) => {
      if (cancelled) return;
      setPlansResult({ organizationId, scope: overviewScope, data });
      setPlansFetching(false);
      if (!initialOverviewResolved.current) { initialOverviewResolved.current = true; onInitialDashboardDataReady?.(); }
    }).catch((error: unknown) => {
      if (cancelled) return;
      setPlansFetching(false);
      setPlansError(overviewErrorState(error));
      if (!initialOverviewResolved.current) { initialOverviewResolved.current = true; onInitialDashboardDataReady?.(); }
    });
    return () => { cancelled = true; };
  }, [accessToken, dashboardRole, onInitialDashboardDataReady, overviewReloadKey, overviewScope, plansPeriod, restrictedMode, session.organization.dashboardAccessMode, session.organization.id, session.organization.membershipId]);

  useEffect(() => {
    if (restrictedMode || !canLoadDashboardOperationalData(session.organization.dashboardAccessMode)) {
      onInitialDashboardDataReady?.();
      return undefined;
    }
    let cancelled = false;
    const organizationId = session.organization.id;
    const key = dashboardKeys.overviewUsage(organizationId, usagePeriod, overviewScope);
    const cached = dashboardDataCache.getSnapshot<DashboardOverview>(key).data;
    if (cached) setUsageResult({ organizationId, scope: overviewScope, data: cached });
    setUsageError(null);
    setUsageFetching(dashboardDataCache.isStale(key));
    void dashboardDataCache.fetch(key, () => getDashboardOverview(accessToken, organizationId, usagePeriod, { role: dashboardRole, membershipId: session.organization.membershipId }), false,
      dashboardKeys.overviewRequest(organizationId, usagePeriod, overviewScope)).then((data) => {
      if (cancelled) return;
      setUsageResult({ organizationId, scope: overviewScope, data });
      setUsageFetching(false);
      if (!initialOverviewResolved.current) { initialOverviewResolved.current = true; onInitialDashboardDataReady?.(); }
    }).catch((error: unknown) => {
      if (cancelled) return;
      setUsageFetching(false);
      setUsageError(overviewErrorState(error));
      if (!initialOverviewResolved.current) { initialOverviewResolved.current = true; onInitialDashboardDataReady?.(); }
    });
    return () => { cancelled = true; };
  }, [accessToken, dashboardRole, onInitialDashboardDataReady, overviewReloadKey, overviewScope, restrictedMode, session.organization.dashboardAccessMode, session.organization.id, session.organization.membershipId, usagePeriod]);

  const organizationId = session.organization.id;
  const currentPlansResult = plansResult?.organizationId === organizationId && plansResult.scope === overviewScope ? plansResult.data : null;
  const currentUsageResult = usageResult?.organizationId === organizationId && usageResult.scope === overviewScope ? usageResult.data : null;
  const overview = currentPlansResult || currentUsageResult
    ? {
      ...(currentPlansResult ?? currentUsageResult)!,
      plans: currentPlansResult?.plans ?? currentUsageResult!.plans,
      usage: currentUsageResult?.usage ?? currentPlansResult!.usage,
    }
    : null;
  const overviewStatus: "loading" | "ready" | "error" = overview ? 'ready' : plansError || usageError ? 'error' : 'loading';
  const overviewError = plansError ?? usageError;
  const overviewView = { status: overviewStatus, overview };
  const showPlansRefreshing = useDelayedFetching(plansFetching);
  const showUsageRefreshing = useDelayedFetching(usageFetching);
  const capacityState = capacityDisplayState(overviewView.status, overviewView.overview);
  const activeCount = capacityState.kind === "ready" ? capacityState.activeCount : null;
  const contractedSeats = capacityState.kind === "ready" ? capacityState.contractedSeats : null;
  const availableSeats = capacityState.kind === "ready" ? capacityState.availableSeats : null;
  const capacityBadge = restrictedMode ? undefined : capacityState.kind === "ready"
    ? `${capacityState.activeCount}/${capacityState.contractedSeats}`
    : capacityState.label === "Carregando capacidade..." ? "..." : "—";
  const whatsappLabel = whatsappStatusLabel(session);
  const sidebarIdentity = dashboardSidebarIdentity(session);
  const visibleTab = canAccessDashboardTab(activeTab, session.organization.roles) ? activeTab : 'visao-geral';

  const handleDelete = (id: string) => {
    setSalespeople(salespeople.filter((s) => s.id !== id));
    if (openActionDropdownId === id) {
      setOpenActionDropdownId(null);
    }
    if (deletingPerson?.id === id) {
      setDeletingPerson(null);
    }
  };

  const handleOpenEditEmail = (person: Salesperson) => {
    setOpenActionDropdownId(null);
    setEditingEmailPerson(person);
    setEditEmail(person.email || "");
  };

  const handleSaveEditEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmailPerson || !editEmail.trim()) return;
    const formattedEmail = editEmail.trim().toLowerCase();
    setSalespeople(
      salespeople.map((s) =>
        s.id === editingEmailPerson.id ? { ...s, email: formattedEmail } : s
      )
    );
    setEditingEmailPerson(null);
  };

  const handleOpenEditWhatsapp = (person: Salesperson) => {
    setOpenActionDropdownId(null);
    setEditingWhatsappPerson(person);
    const match = person.whatsapp.match(/^(\+\d{1,4})\s*(.*)$/);
    if (match) {
      setEditDDI(match[1]);
      setEditWhatsapp(match[2]);
    } else {
      setEditDDI("+55");
      setEditWhatsapp(person.whatsapp);
    }
  };

  const handleEditPhoneChange = (val: string) => {
    const raw = val.replace(/\D/g, "");
    if (editDDI === "+55") {
      const ddd = raw.slice(0, 2);
      const p1 = raw.slice(2, 7);
      const p2 = raw.slice(7, 11);
      let res = "";
      if (ddd) res += ddd;
      if (p1) res += ` ${p1}`;
      if (p2) res += `-${p2}`;
      setEditWhatsapp(res);
    } else {
      setEditWhatsapp(raw);
    }
  };

  const handleSaveEditWhatsapp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWhatsappPerson || !editWhatsapp.trim()) return;
    const fullPhone = `${editDDI} ${editWhatsapp.trim()}`;
    setSalespeople(
      salespeople.map((s) =>
        s.id === editingWhatsappPerson.id ? { ...s, whatsapp: fullPhone } : s
      )
    );
    setEditingWhatsappPerson(null);
    setIsEditDDIDropdownOpen(false);
  };

  const handlePhoneChange = (val: string) => {
    const raw = val.replace(/\D/g, "");
    if (newDDI === "+55") {
      const ddd = raw.slice(0, 2);
      const p1 = raw.slice(2, 7);
      const p2 = raw.slice(7, 11);
      let res = "";
      if (ddd) res += ddd;
      if (p1) res += ` ${p1}`;
      if (p2) res += `-${p2}`;
      setNewWhatsapp(res);
    } else {
      setNewWhatsapp(raw);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newWhatsapp) return;

    if (capacityState.kind !== "ready") return;
    if (availableSeats === null || availableSeats <= 0) {
      alert("Limite de acessos do plano atingido.");
      return;
    }

    const newSalesperson: Salesperson = {
      id: Math.random().toString(36).substr(2, 9),
      name: newName,
      email: newEmail.trim() || undefined,
      whatsapp: `${newDDI} ${newWhatsapp}`,
      status: "Ativo",
      messageCount: 0,
      lastConversation: "Sem registros",
      plansGeneratedMonth: 0,
      history24h: [],
    };

    setSalespeople([...salespeople, newSalesperson]);
    setNewName("");
    setNewEmail("");
    setNewWhatsapp("");
    setNewDDI("+55");
    setIsModalOpen(false);
    setIsDDIDropdownOpen(false);
  };

  const commercialNavItems = commercialFeatureNavigation(session.organization.capabilities).map((item) => ({
    ...item,
    icon: item.id === 'calendario' ? Calendar : Briefcase,
    badge: undefined,
  }));
  const configuredNavItems = [
    { id: 'visao-geral' as const, label: 'Visão geral', icon: LayoutDashboard, available: true, lockedMessage: undefined, badge: undefined },
    { id: 'equipe' as const, label: 'Equipe', icon: Users, available: true, lockedMessage: undefined, badge: isOwner ? capacityBadge : undefined },
    { id: 'monitoramento' as const, label: 'Monitoramento', icon: Activity, available: true, lockedMessage: undefined, badge: undefined },
    ...commercialNavItems,
    ...(isOwner ? [{ id: 'planos' as const, label: 'Planos', icon: CreditCard, available: true, lockedMessage: undefined, badge: '60% OFF' }] : []),
  ];
  const navItems = restrictDashboardNavigation(configuredNavItems, session.organization.roles, session.organization.dashboardAccessMode);
  const handleNavigation = (item: typeof navItems[number], closeMobileDrawer = false) => {
    if (restrictedMode) {
      setLockedFeature(null);
      setActiveTab(item.id);
    } else if (item.id === 'calendario' || item.id === 'crm') {
      const action = resolveCommercialFeatureClick(item);
      if (action.type === 'locked') {
        setActiveTab(action.id);
        setLockedFeature(item);
      } else {
        setLockedFeature(null);
        setActiveTab(action.id);
      }
    } else {
      setLockedFeature(null);
      setActiveTab(item.id);
    }
    if (closeMobileDrawer) setIsMobileDrawerOpen(false);
  };

  return (
    <div className="bg-gray-50 flex h-dvh min-h-0 w-full flex-col overflow-hidden text-slate-800 font-sans lg:h-full lg:flex-row">
      <aside
        className={`${
          isSidebarCollapsed ? 'w-20' : 'w-64'
        } bg-white border-r border-slate-200 flex h-full min-h-0 flex-col hidden lg:flex transition-[width] duration-300 ease-in-out shrink-0 select-none overflow-x-hidden`}
      >
        {/* Top Header of Sidebar */}
        {isSidebarCollapsed ? (
          <div className="py-4 px-2 flex flex-col items-center border-b border-slate-100">
            <Logo className="w-8 h-8 shrink-0" />
          </div>
        ) : (
          <div className="p-5 flex items-center border-b border-slate-100">
            <div className="flex items-center space-x-2.5">
              <Logo className="w-8 h-8 shrink-0" />
              <span className="text-xl font-bold tracking-tight text-slate-900">Ceruti</span>
            </div>
          </div>
        )}

        {/* Navigation Items */}
        <nav className={`flex-1 min-h-0 overflow-y-auto ${isSidebarCollapsed ? 'px-2 py-4 space-y-2' : 'px-3 py-4 space-y-1'} overflow-x-hidden`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = visibleTab === item.id;

            if (isSidebarCollapsed) {
              return (
                <div key={item.id} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => handleNavigation(item)}
                    className={`w-11 h-11 flex items-center justify-center rounded-xl transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      isActive
                        ? 'bg-emerald-50 text-[#00a83e] shadow-xs ring-1 ring-emerald-200/60'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                    aria-label={item.available ? item.label : `${item.label}. Bloqueado. ${item.lockedMessage}`}
                    title={item.available ? item.label : item.lockedMessage}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="relative flex items-center justify-center">
                      <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#00a83e]' : item.available ? 'text-slate-500' : 'text-slate-400'}`} />
                      {!item.available && <LockKeyhole aria-hidden="true" className="absolute -right-1.5 -bottom-1.5 h-3 w-3 rounded-full bg-white p-0.5 text-slate-400" />}
                    </span>
                  </button>

                </div>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigation(item)}
                aria-label={item.available ? item.label : `${item.label}. Bloqueado. ${item.lockedMessage}`}
                title={item.available ? undefined : item.lockedMessage}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isActive
                    ? 'bg-emerald-50 text-[#00a83e] font-semibold ring-1 ring-emerald-200/50'
                    : item.available ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-500'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#00a83e]' : 'text-slate-500'}`} />
                <span className="min-w-0 flex-1 truncate text-left text-sm">{item.label}</span>
                {!item.available && <LockKeyhole aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
              </button>
            );
          })}
        </nav>

        {/* User Profile and Logout */}
        {isSidebarCollapsed ? (
          <div className="p-3 border-t border-slate-100 flex flex-col items-center space-y-3 shrink-0 mt-auto">
            <div className="w-9 h-9 rounded-full bg-slate-200 border-2 border-white shadow-xs overflow-hidden flex items-center justify-center shrink-0 cursor-default">
                <div className="bg-blue-100 text-blue-700 w-full h-full flex items-center justify-center text-xs font-bold">{sidebarIdentity.initials}</div>
            </div>
            <div>
              <button
                type="button"
                onClick={onLogout}
                className="p-2 text-slate-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                aria-label="Sair"
                title="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 border-t border-slate-100 items-center flex justify-between shrink-0 mt-auto">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-slate-200 border-2 border-white shadow-xs overflow-hidden flex items-center justify-center shrink-0">
                <div className="bg-blue-100 text-blue-700 w-full h-full flex items-center justify-center text-xs font-bold">{sidebarIdentity.initials}</div>
              </div>
              <div className="flex flex-col text-left min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate" title={sidebarIdentity.fullName} aria-label={sidebarIdentity.fullName}>{sidebarIdentity.displayName}</span>
                <span className="text-xs text-slate-500 truncate">{sidebarIdentity.role}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
              title="Sair do sistema"
              aria-label="Sair"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[300px] z-0 pointer-events-auto" style={{ maskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)' }}>
          <Prism
            animationType="rotate"
            timeScale={0.5}
            height={3.5}
            baseWidth={5.5}
            scale={3.6}
            hueShift={0}
            colorFrequency={1}
            noise={0}
            glow={1}
          />
        </div>

        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-8 flex items-center justify-between shadow-xs shrink-0 relative z-20 transition-colors">
          {/* Mobile Header: Hamburger + Logo + Badge */}
          <div className="min-w-0 flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={(event) => {
                if (!isMobileDrawerOpen) mobileDrawerOpener.current = event.currentTarget;
                setIsMobileDrawerOpen((open) => !open);
              }}
              className="min-h-11 min-w-11 flex shrink-0 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#00a83e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={isMobileDrawerOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
              aria-expanded={isMobileDrawerOpen}
              aria-controls="mobile-navigation-drawer"
            >
              {isMobileDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center space-x-1.5 shrink-0">
              <Logo className="w-7 h-7 shrink-0" />
              <span className="text-base font-black tracking-tight text-slate-900 hidden sm:inline">Ceruti</span>
            </div>
            <div className="h-4 w-px bg-slate-200 mx-1 hidden sm:block" />
              <span className="text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-full truncate max-w-[130px] sm:max-w-[200px] whitespace-nowrap">
              {visibleTab === 'visao-geral'
                ? 'Visão geral'
                : visibleTab === 'equipe'
                ? 'Equipe'
                : visibleTab === 'monitoramento'
                ? 'Monitoramento'
                : visibleTab === 'calendario'
                ? 'Calendário'
                : visibleTab === 'planos'
                ? 'Planos'
                : 'Gestão de CRM'}
            </span>
          </div>

          {/* Desktop Header Title */}
          <div className="hidden lg:flex items-center space-x-3">
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              title={isSidebarCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
              aria-label={isSidebarCollapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-5 h-5 text-slate-600" />
              ) : (
                <PanelLeftClose className="w-5 h-5 text-slate-400" />
              )}
            </button>
            <h1 className="text-lg font-bold text-slate-900">
              {visibleTab === 'visao-geral'
                ? 'Visão geral'
                : visibleTab === 'equipe'
                ? isOwner ? 'Gestão de acessos' : 'Equipe'
                : visibleTab === 'monitoramento'
                ? 'Monitoramento dos colaboradores'
                : visibleTab === 'calendario'
                ? 'Calendário'
                : visibleTab === 'planos'
                ? 'Planos e Assinatura'
                : 'Gestão de CRM'}
            </h1>
          </div>

          {/* Header Action Buttons */}
          <div className="flex items-center space-x-2 sm:space-x-3 ml-auto">
            {!restrictedMode && visibleTab === 'equipe' && isOwner && (
              <button type="button" onClick={() => setTeamAddRequest((value) => value + 1)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-3 sm:px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#008a33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                <Plus className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Adicionar colaborador</span><span className="sm:hidden">Adicionar</span>
              </button>
            )}
            {!restrictedMode && whatsappLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700" title="Status do WhatsApp">
                <Smartphone className="h-3.5 w-3.5" />
                {whatsappLabel}
              </span>
            )}
            <button
              onClick={onLogout}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 lg:hidden"
              title="Sair da conta"
              aria-label="Sair da conta"
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Mobile Slide-Over Drawer Navigation */}
        <AnimatePresence>
          {isMobileDrawerOpen && (
            <div className="fixed inset-0 z-[var(--layer-modal)] lg:hidden flex">
              <motion.button
                type="button"
                aria-label="Fechar menu de navegação"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.12, ease: "easeOut" }}
                onClick={() => setIsMobileDrawerOpen(false)}
                className="fixed inset-0 cursor-default bg-slate-900/60"
              />

              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={reduceMotion ? { duration: 0 } : { type: "tween", duration: 0.16, ease: "easeOut" }}
                id="mobile-navigation-drawer"
                ref={mobileDrawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="Menu de navegação"
                tabIndex={-1}
                onKeyDown={(event) => {
                  const focusable = [...(mobileDrawerRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])];
                  handleDialogKeydown(event, focusable, document.activeElement as HTMLElement | null, () => setIsMobileDrawerOpen(false));
                }}
                className="relative w-[300px] max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 overflow-hidden"
              >
                {/* Drawer Header */}
                <div className="safe-area-top p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                  <div className="flex items-center space-x-2.5">
                    <Logo className="w-8 h-8 shrink-0" />
                    <div>
                      <span className="font-black text-slate-900 text-base leading-tight block">Ceruti</span>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-100/70 px-1.5 py-0.2 rounded">Agro CRM</span>
                    </div>
                  </div>
                </div>

                {/* User Card */}
                <div className="p-4 bg-gradient-to-br from-emerald-50/50 to-slate-50 border-b border-slate-100">
                  <div className="flex items-center space-x-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 font-black text-sm flex items-center justify-center shadow-xs">
                      {sidebarIdentity.initials}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 text-sm truncate" title={sidebarIdentity.fullName} aria-label={sidebarIdentity.fullName}>{sidebarIdentity.displayName}</h4>
                    </div>
                  </div>
                  {!restrictedMode && <div className="bg-white border border-emerald-200/70 rounded-xl p-2.5 flex items-center justify-between text-xs shadow-2xs">
                    <span className="font-semibold text-slate-600">Acessos ativos</span>
                    <span className="font-black text-[#00a83e] bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      {capacityBadge}
                    </span>
                  </div>}
                </div>

                {/* Navigation Items */}
                <div className="p-3 space-y-1.5 flex-1 overflow-y-auto">
                  <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                    Módulos
                  </span>

                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = visibleTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigation(item, true)}
                        aria-label={item.available ? item.label : `${item.label}. Bloqueado. ${item.lockedMessage}`}
                        title={item.available ? undefined : item.lockedMessage}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full min-h-11 flex items-center justify-between gap-2 p-3 rounded-xl text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                          isActive
                            ? 'bg-[#00a83e] text-white font-bold shadow-sm shadow-emerald-500/20'
                            : item.available ? 'text-slate-700 hover:bg-slate-100 font-medium' : 'text-slate-400 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <div className="flex items-center space-x-3">
                          <Icon className={`w-5 h-5 ${isActive ? 'text-white' : item.available ? 'text-slate-500' : 'text-slate-400'}`} />
                          <span className="text-sm">{item.label}</span>
                        </div>
                        {!item.available && <LockKeyhole aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                        {item.badge && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-emerald-50 text-[#00a83e] border border-emerald-200/60'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Footer */}
                <div className="safe-area-bottom p-4 border-t border-slate-100 bg-slate-50/50">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileDrawerOpen(false);
                      onLogout();
                    }}
                    className="w-full min-h-11 flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl text-red-600 hover:bg-red-50 font-bold text-xs border border-red-200 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair do sistema</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <div className={`min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-auto touch-pan-y flex flex-col relative z-10 ${visibleTab === 'crm' ? 'p-3.5 sm:p-5 lg:p-5 space-y-4 sm:space-y-4 lg:space-y-4' : 'p-3.5 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 lg:space-y-8'}`}>
          {restrictedMode ? (
            <RestrictedDashboardContent
              accessToken={accessToken}
              session={session}
              activeTab={visibleTab}
              onNavigateToPlans={() => {
                const plansItem = navItems.find((item) => item.id === 'planos');
                if (plansItem) handleNavigation(plansItem);
              }}
              onRefreshSession={onRefreshSession}
            />
          ) : visibleTab === 'visao-geral' ? (
            <Overview
              overview={overviewView.overview}
              individualPlans={currentPlansResult}
              individualUsage={currentUsageResult}
              role={dashboardRole}
              membershipId={session.organization.membershipId}
              overviewStatus={overviewView.status}
              overviewError={overviewError}
              plansPeriod={plansPeriod}
              usagePeriod={usagePeriod}
              onPlansPeriodChange={setPlansPeriod}
              onUsagePeriodChange={setUsagePeriod}
              plansFetching={showPlansRefreshing}
              usageFetching={showUsageRefreshing}
              plansRefreshError={!!plansError}
              usageRefreshError={!!usageError}
              onRetry={() => setOverviewReloadKey((value) => value + 1)}
            />
          ) : visibleTab === 'equipe' ? (
            isOwner ? (
            <>
              <TeamAccessPanel
                key={session.organization.id}
                accessToken={accessToken}
                organizationId={session.organization.id}
                actorMembershipId={session.organization.membershipId}
                activeCollaborators={activeCount}
                openAddRequest={teamAddRequest}
                consumedAddRequest={consumedTeamAddRequest}
                onConsumeAddRequest={setConsumedTeamAddRequest}
                onIncreaseSeats={seatExpansionEnabled ? openAdditionalLicensePurchase : undefined}
              />
              <div className="hidden">
              {/* Highlighted Quota Card (Cota de Uso) */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="relative overflow-hidden bg-white p-6 sm:p-7 rounded-2xl border border-emerald-100/90 shadow-sm hover:scale-105 hover:shadow-xl hover:z-10 transition-all duration-300 shrink-0 group cursor-default"
              >
                {/* Subtle decorative background glow */}
                <div className="absolute top-0 right-0 w-96 h-full bg-gradient-to-l from-emerald-50/70 via-transparent to-transparent pointer-events-none" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  {/* Left Column: Title & active count */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h3 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
                        {capacityState.kind === "ready" ? activeCount : capacityState.label}
                        {capacityState.kind === "ready" && (
                          <span className="text-lg sm:text-xl font-bold text-slate-400 ml-1">/ {contractedSeats}</span>
                        )}
                      </h3>
                      <span className="text-sm font-semibold text-slate-600">
                        colaboradores ativos
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Quick stat chip */}
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl px-4 py-2.5 text-center min-w-[90px] shadow-2xs">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-700 block mb-0.5">Disponíveis</span>
                      <span className="text-lg font-black text-[#00a83e]">
                        {capacityState.kind === "ready" ? availableSeats : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* WhatsApp Management */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col flex-1 overflow-visible min-h-0">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50 shrink-0">
                  <div className="flex items-center space-x-2.5">
                    <h4 className="font-bold text-slate-900 text-base">Colaboradores cadastrados</h4>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-[#00a83e] border border-emerald-200/60">
                      {filteredSalespeople.length}
                      {searchQuery.trim() && (
                        <span className="text-slate-400 font-normal ml-1">de {salespeople.length}</span>
                      )}
                    </span>
                  </div>

                  {/* Lupa de busca por colaborador */}
                  <div className="flex items-center space-x-3 w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar por colaborador, email ou telefone..."
                        className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent text-slate-900 placeholder:text-slate-400 transition-all shadow-xs"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                          title="Limpar busca"
                          aria-label="Limpar busca"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Visualização em Cards Nativos para Mobile */}
                <div className="block sm:hidden p-3 space-y-3 flex-1 pb-16">
                  {filteredSalespeople.length === 0 ? (
                    <div className="py-12 text-center px-4 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                      <Search className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">Nenhum colaborador encontrado</p>
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="text-xs text-[#00a83e] font-bold mt-2 underline"
                        >
                          Limpar busca
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredSalespeople.map((person) => (
                      <div
                        key={person.id}
                        className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3 relative"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 font-black text-xs flex items-center justify-center border border-slate-200 shrink-0">
                              {getInitials(person.name)}
                            </div>
                            <div className="min-w-0">
                              <h5 className="font-bold text-slate-900 text-sm truncate" title={formatFullName(person.name)}>{formatFullName(person.name)}</h5>
                              <span
                                className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider mt-0.5 ${
                                  person.status === "Ativo"
                                    ? "bg-emerald-100 text-[#00a83e]"
                                    : "bg-slate-100 text-slate-400"
                                }`}
                              >
                                {person.status}
                              </span>
                            </div>
                          </div>

                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionDropdownId(
                                  openActionDropdownId === person.id ? null : person.id
                                );
                              }}
                              className={`p-2 rounded-xl transition-all inline-flex items-center justify-center ${
                                openActionDropdownId === person.id
                                  ? "bg-slate-200 text-slate-900 shadow-xs"
                                  : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                              }`}
                              title="Opções do colaborador"
                              aria-label="Ações do colaborador"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            <AnimatePresence>
                              {openActionDropdownId === person.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionDropdownId(null);
                                    }}
                                  />
                                  <motion.div
                                    initial={{ opacity: 0, scale: 0.95, y: -4 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95, y: -4 }}
                                    transition={{ duration: 0.12 }}
                                    className="absolute right-0 top-full mt-1 w-52 bg-white rounded-2xl shadow-xl shadow-slate-900/15 border border-slate-100 z-40 py-1.5 overflow-hidden text-left"
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEditEmail(person);
                                      }}
                                      className="w-full px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-700 flex items-center space-x-2.5 transition-colors group"
                                    >
                                      <Mail className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-colors" />
                                      <span>Alterar E-mail</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEditWhatsapp(person);
                                      }}
                                      className="w-full px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-700 flex items-center space-x-2.5 transition-colors group"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-colors" />
                                      <span>Alterar WhatsApp</span>
                                    </button>

                                    <div className="my-1 border-t border-slate-100" />

                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenActionDropdownId(null);
                                        setDeletingPerson(person);
                                      }}
                                      className="w-full px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center space-x-2.5 transition-colors group"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-red-500 group-hover:scale-110 transition-transform" />
                                      <span>Excluir colaborador</span>
                                    </button>
                                  </motion.div>
                                </>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                          <button
                            type="button"
                            onClick={() => handleOpenEditEmail(person)}
                            className="flex items-center justify-between w-full text-left py-1 text-slate-600 hover:text-emerald-700 group cursor-pointer"
                          >
                            <span className="flex items-center space-x-2 min-w-0">
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono text-xs text-slate-700 truncate group-hover:text-emerald-700">
                                {person.email || "Sem e-mail cadastrado"}
                              </span>
                            </span>
                            <Pencil className="w-3 h-3 text-slate-300 group-hover:text-emerald-600 shrink-0 ml-1" />
                          </button>

                          <div className="flex items-center justify-between py-1 text-slate-600">
                            <span className="flex items-center space-x-2">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono text-xs text-slate-700">{formatPhoneE164(person.whatsapp) ?? person.whatsapp}</span>
                            </span>
                            <a
                              href={`https://wa.me/${person.whatsapp.replace(/\D/g, "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-bold text-[#00a83e] bg-emerald-50 px-2 py-0.5 rounded-lg hover:bg-emerald-100"
                            >
                              Conversar
                            </a>
                          </div>

                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                            <span className="flex items-center space-x-1.5">
                              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>Último uso</span>
                            </span>
                            <span className="font-medium text-slate-600">{person.lastConversation}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Visualização em Tabela para Desktop e Tablets */}
                <div className="hidden sm:block overflow-x-auto flex-1 pb-16">
                  <table className="w-full text-left border-collapse min-w-[760px]">
                    <thead className="bg-gray-50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-100 sticky top-0 z-10">
                      <tr>
                        <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">Colaborador</th>
                        <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">Email</th>
                        <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">WhatsApp</th>
                        <th className="px-5 sm:px-6 py-3.5 whitespace-nowrap">Último Uso</th>
                        <th className="px-5 sm:px-6 py-3.5 text-right whitespace-nowrap">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      <AnimatePresence>
                        {filteredSalespeople.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-6 py-12 text-center text-slate-500 text-sm">
                              {searchQuery.trim() ? (
                                <div className="flex flex-col items-center justify-center space-y-2">
                                  <Search className="w-8 h-8 text-slate-300" />
                                  <p className="text-slate-700 font-medium">
                                    Nenhum colaborador encontrado para "{searchQuery}"
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    className="text-xs text-[#00a83e] font-semibold hover:underline"
                                  >
                                    Limpar filtro de busca
                                  </button>
                                </div>
                              ) : (
                                "Nenhum colaborador cadastrado no momento."
                              )}
                            </td>
                          </tr>
                        )}
                        {filteredSalespeople.map((person, index) => {
                          const isNearBottom = index >= filteredSalespeople.length - 1 && filteredSalespeople.length > 1;
                          return (
                            <motion.tr
                              key={person.id}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: -20 }}
                              transition={{ duration: 0.2, delay: index * 0.04 }}
                              className="hover:bg-emerald-50/40 transition-colors group cursor-default"
                            >
                              {/* 1. COLABORADOR */}
                              <td className="px-5 sm:px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center space-x-3">
                                  <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 shrink-0 shadow-xs group-hover:border-emerald-300 group-hover:bg-emerald-50 transition-colors">
                                    {getInitials(person.name)}
                                  </div>
                                  <div className="flex items-center space-x-2">
                                    <span className="font-semibold text-slate-900 group-hover:text-emerald-800 transition-colors">
                                      {formatFullName(person.name)}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider ${
                                        person.status === "Ativo"
                                          ? "bg-emerald-100 text-[#00a83e]"
                                          : "bg-slate-100 text-slate-400"
                                      }`}
                                    >
                                      {person.status}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* 2. EMAIL */}
                              <td className="px-5 sm:px-6 py-4 text-slate-600 font-medium text-xs whitespace-nowrap group-hover:text-emerald-700 transition-colors">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditEmail(person);
                                  }}
                                  className="flex items-center space-x-1.5 hover:text-emerald-700 transition-colors text-left group/email cursor-pointer"
                                  title="Editar e-mail do colaborador"
                                >
                                  <Mail className="w-3.5 h-3.5 text-slate-400 group-hover/email:text-emerald-600 transition-colors shrink-0" />
                                  <span className="font-mono text-xs text-slate-700 group-hover/email:text-emerald-700 group-hover/email:underline underline-offset-2">
                                    {person.email || "Sem e-mail cadastrado"}
                                  </span>
                                  <Pencil className="w-3 h-3 text-slate-300 opacity-0 group-hover/email:opacity-100 group-hover/email:text-emerald-600 transition-opacity shrink-0 ml-1" />
                                </button>
                              </td>

                              {/* 3. WHATSAPP */}
                              <td className="px-5 sm:px-6 py-4 text-slate-600 font-mono text-xs font-medium whitespace-nowrap group-hover:text-emerald-700 transition-colors">
                                <div className="flex items-center space-x-1.5">
                                  <Phone className="w-3 h-3 text-slate-400 group-hover:text-emerald-600 transition-colors shrink-0" />
                                  <span>{formatPhoneE164(person.whatsapp) ?? person.whatsapp}</span>
                                </div>
                              </td>

                              {/* 4. ÚLTIMO USO */}
                              <td className="px-5 sm:px-6 py-4 text-slate-600 whitespace-nowrap">
                                <div className="flex items-center space-x-1.5 text-xs font-medium">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{person.lastConversation}</span>
                                </div>
                              </td>

                              {/* 4. AÇÃO "3 PONTINHOS" (COM OPÇÕES: ALTERAR WHATSAPP E LIXEIRA EXCLUIR) */}
                              <td className="px-5 sm:px-6 py-4 text-right whitespace-nowrap relative">
                                <div className="inline-block text-left relative">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenActionDropdownId(
                                        openActionDropdownId === person.id ? null : person.id
                                      );
                                    }}
                                    className={`p-2 rounded-xl transition-all inline-flex items-center justify-center ${
                                      openActionDropdownId === person.id
                                        ? "bg-slate-200 text-slate-900 shadow-xs"
                                        : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                    }`}
                                    title="Opções do colaborador"
                                    aria-label="Ações do colaborador"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>

                                  <AnimatePresence>
                                    {openActionDropdownId === person.id && (
                                      <>
                                        <div
                                          className="fixed inset-0 z-30"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setOpenActionDropdownId(null);
                                          }}
                                        />
                                        <motion.div
                                          initial={{ opacity: 0, scale: 0.95, y: isNearBottom ? 4 : -4 }}
                                          animate={{ opacity: 1, scale: 1, y: 0 }}
                                          exit={{ opacity: 0, scale: 0.95, y: isNearBottom ? 4 : -4 }}
                                          transition={{ duration: 0.12 }}
                                          className={`absolute right-0 w-52 bg-white rounded-2xl shadow-xl shadow-slate-900/15 border border-slate-100 z-40 py-1.5 overflow-hidden text-left ${
                                            isNearBottom ? "bottom-full mb-1 origin-bottom-right" : "top-full mt-1 origin-top-right"
                                          }`}
                                        >
                                          {/* OPÇÃO 1: ALTERAR EMAIL */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleOpenEditEmail(person);
                                            }}
                                            className="w-full px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-700 flex items-center space-x-2.5 transition-colors group"
                                          >
                                            <Mail className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-colors" />
                                            <span>Alterar E-mail</span>
                                          </button>

                                          {/* OPÇÃO 2: ALTERAR WHATSAPP */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleOpenEditWhatsapp(person);
                                            }}
                                            className="w-full px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-700 flex items-center space-x-2.5 transition-colors group"
                                          >
                                            <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-colors" />
                                            <span>Alterar WhatsApp</span>
                                          </button>

                                          <div className="my-1 border-t border-slate-100" />

                                          {/* OPÇÃO 2: LIXEIRA DE REMOVER/EXCLUIR */}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setOpenActionDropdownId(null);
                                              setDeletingPerson(person);
                                            }}
                                            className="w-full px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center space-x-2.5 transition-colors group"
                                          >
                                            <Trash2 className="w-3.5 h-3.5 text-red-500 group-hover:scale-110 transition-transform" />
                                            <span>Excluir colaborador</span>
                                          </button>
                                        </motion.div>
                                      </>
                                    )}
                                  </AnimatePresence>
                                </div>
                              </td>
                            </motion.tr>
                          );
                        })}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </div>
              </div>
              </div>
            </>
            ) : <SellerTeamPanel accessToken={accessToken} session={session} />
          ) : visibleTab === 'monitoramento' ? (
            <React.Suspense fallback={<div role="status" aria-label="Carregando monitoramento" className="min-h-[26rem] animate-pulse rounded-xl border border-slate-200 bg-white" />}>
              <SellerMonitoring
                key={`${session.organization.id}:${session.organization.membershipId}:${dashboardRole}`}
                accessToken={accessToken}
                organizationId={session.organization.id}
                roles={session.organization.roles}
                currentMembershipId={session.organization.membershipId}
                currentUserName={session.user?.name ?? 'Usuário'}
                monitoringPeriod={monitoringPeriod}
                onMonitoringPeriodChange={setMonitoringPeriod}
              />
            </React.Suspense>
          ) : visibleTab === 'calendario' ? (
            <CommercialFeatureGate
              featureName="Calendário"
              requiredPlan="Semestral"
              allowed={session.organization.capabilities?.automaticScheduling === true}
            >
              <React.Suspense fallback={<div role="status" aria-label="Carregando calendário" className="ceruti-calendar-skeleton min-h-[26rem] rounded-xl border border-slate-200" />}>
                <CalendarView
                  key={`${session.organization.id}:${session.organization.membershipId}:${dashboardRole}`}
                  accessToken={accessToken}
                  organizationId={session.organization.id}
                  currentMembershipId={session.organization.membershipId}
                  roles={session.organization.roles}
                  currentUserName={session.user?.name ?? 'Usuário'}
                  initialOAuthCallback={initialAgentCampoOAuthCallback}
                />
              </React.Suspense>
            </CommercialFeatureGate>
          ) : visibleTab === 'planos' && isOwner ? (
            <PlansView
              accessToken={accessToken}
              organizationId={session.organization.id}
              canPurchaseLicenses={isOwner}
              onAddLicenses={seatExpansionEnabled ? openAdditionalLicensePurchase : undefined}
              onManageTeam={() => {
                const teamItem = navItems.find((item) => item.id === 'equipe');
                if (teamItem) handleNavigation(teamItem);
              }}
            />
          ) : (
            <CommercialFeatureGate
              featureName="CRM"
              requiredPlan="Anual"
              allowed={session.organization.capabilities?.intelligentCrm === true}
            >
              <React.Suspense fallback={<div role="status" aria-label="Carregando CRM" className="min-h-[26rem] animate-pulse rounded-xl border border-slate-200 bg-white" />}>
                <CRMServerView key={`${session.organization.id}:${session.organization.membershipId}:${dashboardRole}`} accessToken={accessToken} session={session} />
              </React.Suspense>
            </CommercialFeatureGate>
          )}

        </div>
      </main>

      {/* Botão Flutuante de WhatsApp (67 99819-0294) com mensagem 'Olá, tenho uma dúvida!' */}
      <div className="safe-area-floating-bottom fixed right-4 md:right-5 z-40 flex items-center group">
        <a
          href="https://api.whatsapp.com/send?phone=5567998190294&text=Ol%C3%A1%2C%20tenho%20uma%20d%C3%BAvida%21"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center space-x-2 bg-[#25D366] hover:bg-[#20ba5a] text-white px-4 py-3 rounded-full shadow-lg shadow-emerald-600/30 hover:shadow-xl hover:shadow-emerald-600/40 hover:-translate-y-0.5 transition-all duration-200 active:scale-95 font-semibold text-sm"
          title="Falar no WhatsApp: (67) 99819-0294"
          aria-label="Falar no WhatsApp com suporte"
        >
          <MessageCircle className="w-5 h-5 fill-current" />
          <span className="hidden sm:inline">Suporte</span>
        </a>
      </div>

      {/* Add Modal */}
      <AnimatePresence>
        {!restrictedMode && isModalOpen && (
          <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setIsModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md relative z-10 border border-slate-100 font-sans"
            >
              <div className="flex justify-between items-center p-6 border-b border-slate-100">
                <h3 className="text-lg font-bold text-slate-900">Novo Acesso</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAdd} className="p-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Nome do Colaborador
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm"
                      placeholder="Ex: Ana Souza"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Número do WhatsApp
                    </label>
                    <div className="flex space-x-2 relative">
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsDDIDropdownOpen(!isDDIDropdownOpen)}
                          className="w-[104px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm bg-white flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2">
                            <img src={`https://flagcdn.com/w20/${COUNTRIES.find(c => c.code === newDDI)?.flag}.png`} alt="" className="w-5 h-auto object-cover rounded-sm border border-slate-100" />
                            <span className="font-semibold">{newDDI}</span>
                          </div>
                        </button>

                        <AnimatePresence>
                          {isDDIDropdownOpen && (
                            <>
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-40"
                                onClick={() => setIsDDIDropdownOpen(false)}
                              />
                              <motion.div
                                initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.15 }}
                                className="absolute top-full left-0 mt-2 w-56 max-h-60 overflow-y-auto bg-white rounded-xl shadow-xl shadow-slate-900/10 border border-slate-100 z-50 py-1"
                              >
                                {COUNTRIES.map(c => (
                                  <button
                                    key={c.code}
                                    type="button"
                                    onClick={() => {
                                      setNewDDI(c.code);
                                      setNewWhatsapp("");
                                      setIsDDIDropdownOpen(false);
                                    }}
                                    className={`w-full px-4 py-2.5 flex items-center space-x-3 hover:bg-slate-50 transition-colors text-sm text-left ${newDDI === c.code ? 'bg-emerald-50/50' : ''}`}
                                  >
                                    <img src={`https://flagcdn.com/w20/${c.flag}.png`} alt={c.name} className="w-5 h-auto object-cover rounded-sm border border-slate-100" />
                                    <div className="flex flex-col">
                                      <span className="font-semibold text-slate-700 leading-tight">{c.code}</span>
                                      <span className="text-[10px] text-slate-500 leading-tight">{c.name}</span>
                                    </div>
                                  </button>
                                ))}
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </div>
                      <input
                        type="tel"
                        required
                        value={newWhatsapp}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm font-mono placeholder:font-sans"
                        placeholder={newDDI === "+55" ? "11 9XXXX-XXXX" : "Número"}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      E-mail Corporativo <span className="text-slate-400 font-normal text-xs">(Opcional)</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm placeholder:text-slate-400"
                        placeholder="Ex: ana.souza@exemplo.com"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-8 flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-5 py-2.5 rounded-xl hover:bg-slate-50 text-slate-700 font-semibold transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#00a83e] hover:bg-emerald-700 hover:shadow-lg hover:-translate-y-0.5 text-white font-semibold shadow-md shadow-emerald-500/20 transition-all duration-200 text-sm"
                  >
                    Salvar Acesso
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Email Modal */}
      <AnimatePresence>
        {!restrictedMode && editingEmailPerson && (
          <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setEditingEmailPerson(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative z-10 border border-slate-100"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#00a83e] flex items-center justify-center">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Alterar E-mail</h3>
                    <p className="text-xs text-slate-500">{editingEmailPerson.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEmailPerson(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-50 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditEmail}>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Novo E-mail Corporativo
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm placeholder:text-slate-400"
                      placeholder="Ex: colaborador@exemplo.com"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    O e-mail será atualizado na lista de acessos da equipe e filtros de busca.
                  </p>
                </div>

                <div className="mt-8 flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setEditingEmailPerson(null)}
                    className="px-5 py-2.5 rounded-xl hover:bg-slate-50 text-slate-700 font-semibold transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#00a83e] hover:bg-emerald-700 hover:shadow-lg hover:-translate-y-0.5 text-white font-semibold shadow-md shadow-emerald-500/20 transition-all duration-200 text-sm"
                  >
                    Salvar Alteração
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit WhatsApp Modal */}
      <AnimatePresence>
        {!restrictedMode && editingWhatsappPerson && (
          <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => {
                setEditingWhatsappPerson(null);
                setIsEditDDIDropdownOpen(false);
              }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative z-10 border border-slate-100"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#00a83e] flex items-center justify-center">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Alterar WhatsApp</h3>
                    <p className="text-xs text-slate-500">{editingWhatsappPerson.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingWhatsappPerson(null);
                    setIsEditDDIDropdownOpen(false);
                  }}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-50 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditWhatsapp}>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Novo Número de WhatsApp
                  </label>
                  <div className="flex space-x-2 relative">
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsEditDDIDropdownOpen(!isEditDDIDropdownOpen)}
                        className="w-[104px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm bg-white flex items-center justify-between"
                      >
                        <div className="flex items-center space-x-2">
                          <img
                            src={`https://flagcdn.com/w20/${COUNTRIES.find(c => c.code === editDDI)?.flag || 'br'}.png`}
                            alt=""
                            className="w-5 h-auto object-cover rounded-sm border border-slate-100"
                          />
                          <span className="font-semibold">{editDDI}</span>
                        </div>
                      </button>

                      <AnimatePresence>
                        {isEditDDIDropdownOpen && (
                          <>
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="fixed inset-0 z-40"
                              onClick={() => setIsEditDDIDropdownOpen(false)}
                            />
                            <motion.div
                              initial={{ opacity: 0, y: -5 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -5 }}
                              transition={{ duration: 0.15 }}
                              className="absolute top-full left-0 mt-2 w-56 max-h-60 overflow-y-auto bg-white rounded-xl shadow-xl shadow-slate-900/10 border border-slate-100 z-50 py-1"
                            >
                              {COUNTRIES.map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => {
                                    setEditDDI(c.code);
                                    setEditWhatsapp("");
                                    setIsEditDDIDropdownOpen(false);
                                  }}
                                  className={`w-full px-4 py-2.5 flex items-center space-x-3 hover:bg-slate-50 transition-colors text-sm text-left ${
                                    editDDI === c.code ? "bg-emerald-50/50" : ""
                                  }`}
                                >
                                  <img
                                    src={`https://flagcdn.com/w20/${c.flag}.png`}
                                    alt={c.name}
                                    className="w-5 h-auto object-cover rounded-sm border border-slate-100"
                                  />
                                  <div className="flex flex-col">
                                    <span className="font-semibold text-slate-700 leading-tight">
                                      {c.code}
                                    </span>
                                    <span className="text-[10px] text-slate-500 leading-tight">
                                      {c.name}
                                    </span>
                                  </div>
                                </button>
                              ))}
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                    <input
                      type="tel"
                      required
                      value={editWhatsapp}
                      onChange={(e) => handleEditPhoneChange(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#00a83e] focus:border-transparent transition-all duration-200 text-slate-900 text-sm font-mono placeholder:font-sans"
                      placeholder={editDDI === "+55" ? "11 9XXXX-XXXX" : "Número"}
                    />
                  </div>
                </div>

                <div className="mt-8 flex justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWhatsappPerson(null);
                      setIsEditDDIDropdownOpen(false);
                    }}
                    className="px-5 py-2.5 rounded-xl hover:bg-slate-50 text-slate-700 font-semibold transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#00a83e] hover:bg-emerald-700 hover:shadow-lg hover:-translate-y-0.5 text-white font-semibold shadow-md shadow-emerald-500/20 transition-all duration-200 text-sm"
                  >
                    Salvar Alteração
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {!restrictedMode && deletingPerson && (
          <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
              onClick={() => setDeletingPerson(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl relative z-10 border border-slate-100 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Excluir Colaborador</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-2">
                Tem certeza que deseja remover o acesso de <strong className="text-slate-800">{deletingPerson.name}</strong> ({formatPhoneE164(deletingPerson.whatsapp) ?? deletingPerson.whatsapp})?
              </p>
              <div className="mt-6 flex space-x-3">
                <button
                  type="button"
                  onClick={() => setDeletingPerson(null)}
                  className="flex-1 px-4 py-2.5 rounded-xl hover:bg-slate-100 text-slate-700 font-semibold transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(deletingPerson.id)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold shadow-md shadow-red-500/20 transition-all text-sm"
                >
                  Confirmar Exclusão
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {!restrictedMode && historyModalPerson && (
          <div className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setHistoryModalPerson(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative z-10 w-full max-w-sm flex flex-col rounded-[2.5rem] sm:rounded-[3rem] border-[6px] sm:border-[8px] border-slate-900 shadow-2xl bg-[#e5ddd5] h-[80vh] sm:h-[600px] overflow-hidden"
              style={{ backgroundImage: 'url("https://www.transparenttextures.com/patterns/cubes.png")', backgroundSize: '100px' }}
            >
              <div className="absolute top-0 inset-x-0 h-6 bg-slate-900 rounded-b-2xl w-32 mx-auto z-20"></div>

              {/* WhatsApp Header Mockup */}
              <div className="bg-[#075e54] pt-8 pb-3 px-4 flex items-center text-white shrink-0 shadow-md relative z-10">
                <button onClick={() => setHistoryModalPerson(null)} className="mr-2 hover:bg-white/10 rounded-full p-1 transition-colors">
                  <X className="w-5 h-5" />
                </button>
                <div className="w-9 h-9 bg-slate-200 rounded-full flex items-center justify-center text-slate-600 font-bold mr-3 overflow-hidden shadow-sm">
                   {historyModalPerson.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                   <h4 className="font-semibold text-sm leading-tight text-white truncate">{historyModalPerson.name}</h4>
                   <span className="text-[10px] text-emerald-100 truncate block">{formatPhoneE164(historyModalPerson.whatsapp) ?? historyModalPerson.whatsapp}</span>
                </div>
              </div>

              {/* Chat Area Mockup */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 relative z-0">
                 {historyModalPerson.history24h.length === 0 ? (
                   <div className="bg-[#fff5c4] text-slate-700 text-xs text-center p-2 rounded-lg mx-auto w-3/4 shadow-sm mt-4">
                     Nenhuma mensagem nas últimas 24h
                   </div>
                 ) : (
                   historyModalPerson.history24h.map((msg) => (
                     <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-start' : 'justify-end'}`}>
                       <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm relative ${
                         msg.sender === 'user'
                           ? 'bg-white text-slate-800 rounded-tl-none'
                           : 'bg-[#dcf8c6] text-slate-800 rounded-tr-none'
                       }`}>
                         <p className="pr-10 leading-snug">{msg.text}</p>
                         <span className="text-[9px] text-slate-500 absolute bottom-1 right-2">{msg.timestamp}</span>
                       </div>
                     </div>
                   ))
                 )}
              </div>

              <div className="p-2 shrink-0 bg-[#f0f0f0] flex items-center justify-center shadow-inner relative z-10">
                <div className="bg-white rounded-full w-full py-2 px-4 shadow-sm text-xs text-slate-400">
                  Mensagem
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {!restrictedMode && lockedFeature && (
        <DashboardModal
          titleId="commercial-feature-upgrade-title"
          onClose={() => { setLockedFeature(null); setActiveTab('visao-geral'); }}
        >
          <div className="flex flex-col items-center text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00a83e]">
              <LockKeyhole aria-hidden="true" className="h-6 w-6" />
            </div>
            <h2 id="commercial-feature-upgrade-title" className="text-xl font-bold tracking-tight text-slate-900">
              {isOwner ? `${lockedFeature.label} disponível em um plano superior` : `${lockedFeature.label} não está disponível nesta organização`}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">{isOwner ? lockedFeature.lockedMessage : 'Solicite ao Gestor da organização que habilite este recurso.'}</p>
            {isOwner && <button
              type="button"
              onClick={() => { setLockedFeature(null); setActiveTab('planos'); }}
              className="mt-7 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#00a83e] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              Aprimorar plano
            </button>}
            <button
              type="button"
              onClick={() => { setLockedFeature(null); setActiveTab('visao-geral'); }}
              className="mt-2 min-h-11 rounded-xl px-5 py-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Agora não
            </button>
          </div>
        </DashboardModal>
      )}
      <AdditionalLicensePurchaseDialog
        open={isAdditionalLicenseDialogOpen}
        accessToken={accessToken}
        organizationId={session.organization.id}
        canManageBilling={isOwner}
        onClose={() => setIsAdditionalLicenseDialogOpen(false)}
        onManageTeam={() => {
          setIsAdditionalLicenseDialogOpen(false);
          const teamItem = navItems.find((item) => item.id === 'equipe');
          if (teamItem) handleNavigation(teamItem);
        }}
      />
    </div>
  );
}
