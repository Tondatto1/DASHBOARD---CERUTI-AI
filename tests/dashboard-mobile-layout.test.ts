import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const dashboard = source('../src/components/Dashboard.tsx');
const overview = source('../src/components/Overview.tsx');
const periodSelector = source('../src/components/PeriodSelector.tsx');
const teamAccess = source('../src/components/TeamAccessPanel.tsx');
const teamSharedLayout = source('../src/components/team/TeamSharedLayout.tsx');
const teamLayout = source('../src/dashboard/team.ts');
const calendar = source('../src/components/CalendarView.tsx');
const calendarRow = source('../src/components/calendar/CalendarMemberRow.tsx');
const calendarAgenda = source('../src/components/calendar/CalendarMemberAgenda.tsx');
const calendarEventRow = source('../src/components/calendar/CalendarEventRow.tsx');
const calendarSummary = source('../src/components/calendar/CalendarSummaryCards.tsx');
const monitoring = source('../src/components/Monitoring.tsx');
const crmKanban = source('../src/components/crm/CRMKanbanView.tsx');
const crmServerView = source('../src/components/crm/CRMServerView.tsx');
const styles = source('../src/index.css');
const html = source('../index.html');

function expectMatch(value: string, pattern: RegExp, message: string) {
  assert.ok(pattern.test(value), message);
}

function expectNoMatch(value: string, pattern: RegExp, message: string) {
  assert.ok(!pattern.test(value), message);
}

test('mobile navigation uses the accessible drawer without a bottom bar or reserved space', () => {
  expectNoMatch(dashboard, /Mobile Native Bottom Navigation Bar|md:hidden fixed bottom-0/u, 'mobile bottom navigation should be removed');
  expectNoMatch(dashboard, /pb-28/u, 'main content should not reserve bottom navigation space');
  expectMatch(dashboard, /id="mobile-navigation-drawer"[\s\S]*role="dialog"[\s\S]*aria-modal="true"/u, 'drawer must remain an accessible modal');
  expectMatch(dashboard, /document\.body\.style\.overflow\s*=\s*['"]hidden/u, 'drawer must lock body scrolling');
  expectMatch(dashboard, /aria-current=\{isActive \? ['"]page['"] : undefined\}/u, 'active drawer item must expose page state');
  expectMatch(dashboard, /min-h-11 min-w-11/u, 'mobile menu control must have a 44px touch target');
});

test('mobile CRM keeps vertical scrolling in the page and horizontal scrolling in Kanban', () => {
  expectMatch(dashboard, /overflow-y-auto overscroll-y-auto touch-pan-y/u, 'the fixed mobile shell should expose one touch-first vertical scroll area');
  expectMatch(teamAccess, /lg:max-h-\[62vh\] lg:overflow-y-auto/u, 'the team list should expand on mobile instead of trapping vertical scroll');
  expectMatch(overview, /overflow-visible pr-1 lg:max-h-40 lg:overflow-y-auto/u, 'overview member list should expand on mobile');
  expectMatch(overview, /overflow-visible pr-1 lg:max-h-48 lg:overflow-y-auto/u, 'overview attention list should expand on mobile');
  expectMatch(crmServerView, /containedKanban \? "flex min-w-0 flex-1 flex-col gap-2 overflow-visible[\s\S]*?lg:overflow-hidden"/u, 'CRM Kanban content should expand vertically on mobile');
  expectMatch(crmServerView, /aria-label="Quadro de oportunidades"[\s\S]*?max-h-none min-h-0 min-w-0 flex-none[\s\S]*?overflow-x-auto overflow-y-visible[\s\S]*?touch-auto[\s\S]*?lg:max-h-\[calc\(100dvh-[^\]]+\)\][\s\S]*?lg:overflow-auto lg:overscroll-contain/u, 'mobile Kanban should scroll horizontally while desktop keeps a bounded board');
});

test('mobile sidebar opens without a blur-heavy backdrop or long entrance transition', () => {
  expectMatch(dashboard, /duration: reduceMotion \? 0 : 0\.12/u, 'mobile backdrop should fade in quickly');
  expectMatch(dashboard, /type: "tween", duration: 0\.16/u, 'mobile drawer should use a short transform transition');
  expectNoMatch(dashboard, /fixed inset-0 cursor-default bg-slate-900\/60 backdrop-blur-xs/u, 'drawer backdrop should avoid expensive blur on mobile');
});

test('mobile shell uses the existing large breakpoint and compact Portuguese page labels', () => {
  expectMatch(dashboard, /hidden lg:flex/u, 'desktop sidebar should begin at the shared large breakpoint');
  expectMatch(dashboard, /lg:hidden/u, 'mobile drawer should remain available through tablet');
  expectMatch(dashboard, /visibleTab === 'equipe'[\s\S]*?'Equipe'/u, 'mobile page title should use the short Equipe label');
  expectMatch(dashboard, /visibleTab === 'calendario'[\s\S]*?'Calendário'/u, 'mobile page title should use the Calendário label');
});

test('Overview attention and capacity summaries wrap as groups instead of breaking labels', () => {
  expectMatch(overview, /mb-5 flex flex-col items-start gap-4 border-b[\s\S]*?sm:flex-row/u, 'attention card header should stack on mobile');
  expectMatch(overview, /inline-flex max-w-full shrink-0 flex-wrap items-baseline gap-x-1\.5 gap-y-1 self-start/u, 'attention count and label should wrap with spacing on narrow screens');
  expectMatch(overview, /flex flex-col items-start gap-2 text-sm[\s\S]*?sm:flex-row/u, 'capacity metrics should stack on narrow screens');
});

test('period controls meet touch target size and fit the four-option mobile layout', () => {
  expectMatch(periodSelector, /min-h-11/u, 'period controls must have 44px touch targets');
  expectMatch(periodSelector, /Escolher janela de tempo personalizada/u, 'custom period control should remain available');
});

test('team cards remain in use through tablet widths and present the owner role only once', () => {
  expectMatch(teamLayout, /cards: 'lg:hidden'/u, 'team cards should remain available through tablet');
  expectMatch(teamLayout, /table: 'hidden lg:block'/u, 'wide team table should start at large screens');
  expectNoMatch(teamAccess, /member\.roles\.includes\('OWNER'\)\s*&&\s*<span[^>]*>Proprietário/u, 'the duplicated owner badge should not be rendered');
  expectNoMatch(teamAccess, /break-all/u, 'contact fields should not break every character');
  expectMatch(teamSharedLayout, /grid-cols-1[\s\S]*?sm:grid-cols-\[5\.5rem_minmax\(0,1fr\)\]/u, 'team contact fields should stack before tablet widths');
});

test('drawer closes through backdrop and module selection, then restores focus', () => {
  expectMatch(dashboard, /onClick=\{\(\) => setIsMobileDrawerOpen\(false\)\}/u, 'backdrop should close drawer');
  expectMatch(dashboard, /const handleNavigation = \(item:[\s\S]*?setActiveTab\(item\.id\)[\s\S]*?if \(closeMobileDrawer\) setIsMobileDrawerOpen\(false\)/u, 'shared navigation should change modules and close the drawer on mobile');
  expectMatch(dashboard, /onClick=\{\(\) => handleNavigation\(item, true\)\}/u, 'mobile module selection should use the shared navigation handler');
  expectMatch(dashboard, /restoreOpenerFocus\(mobileDrawerOpener\.current\)/u, 'closing drawer should restore focus');
  expectMatch(dashboard, /setIsMobileDrawerOpen\(\(open\) => !open\)/u, 'header should retain drawer toggle behavior');
});

test('commercial features reuse one access-aware navigation in the desktop sidebar and mobile drawer', () => {
  expectMatch(dashboard, /const commercialNavItems = commercialFeatureNavigation\(session\.organization\.capabilities\)/u, 'sidebar access should come from the selected organization capabilities');
  expectMatch(dashboard, /<nav[\s\S]*?\{navItems\.map\(\(item\) =>/u, 'desktop sidebar should render the shared module list');
  expectMatch(dashboard, /\/\* Mobile Slide-Over Drawer Navigation \*\/[\s\S]*?\{navItems\.map\(\(item\) =>/u, 'mobile drawer should render the same module list');
  expectMatch(dashboard, /!item\.available && <LockKeyhole/u, 'locked features should show a lock in desktop and mobile navigation');
  expectMatch(dashboard, /hidden lg:flex/u, 'desktop navigation should retain its large-screen breakpoint');
  expectMatch(dashboard, /w-\[300px\] max-w-\[85vw\]/u, 'mobile navigation should remain bounded to the viewport');
});

test('locked feature tabs show the plan upgrade CTA only to OWNER', () => {
  expectMatch(dashboard, /setActiveTab\(action\.id\);\s*setLockedFeature\(item\)/u, 'locked module selection should open that module behind its access dialog');
  expectMatch(dashboard, /<DashboardModal[\s\S]*?isOwner \? lockedFeature\.lockedMessage/u, 'locked module content should be covered with role-appropriate access text');
  expectMatch(dashboard, /\{isOwner && <button[\s\S]*?setActiveTab\('planos'\)[\s\S]*?Aprimorar plano/u, 'only OWNER should see the plan upgrade action');
  expectMatch(dashboard, /Solicite ao Gestor da organização que habilite este recurso/u, 'SELLER should see a personal-safe explanation without billing navigation');
  expectMatch(dashboard, /onClose=\{\(\) => \{ setLockedFeature\(null\); setActiveTab\('visao-geral'\); \}\}/u, 'closing the modal should leave the restricted page');
});

test('mobile header, drawer and floating support control honor touch and safe-area rules', () => {
  expectMatch(dashboard, /min-h-11 min-w-11[\s\S]*Sair da conta/u, 'logout control should meet mobile touch target');
  expectMatch(html, /viewport-fit=cover/u, 'safe area env values should be enabled on mobile Safari');
  expectMatch(styles, /\.safe-area-top[\s\S]*safe-area-inset-top/u, 'drawer header should respect top safe area');
  expectMatch(styles, /\.safe-area-bottom[\s\S]*safe-area-inset-bottom/u, 'drawer footer should respect bottom safe area');
  expectMatch(styles, /\.safe-area-floating-bottom/u, 'fixed support control should respect bottom safe area');
});

test('responsive calendar uses the team integration page and compact expandable agenda', () => {
  expectMatch(calendar, /<h1[^>]*>Calendário<\/h1>/u, 'calendar should provide the requested page heading');
  expectMatch(dashboard, /visibleTab === 'calendario'[\s\S]*?'Calendário'/u, 'the Dashboard shell should retain the Calendar title');
  expectNoMatch(calendar, /FullCalendar|mockCalendarAdapter|dayGridMonth|timeGridWeek/u, 'calendar should not render the old date-grid interface');
  expectMatch(calendarRow, /grid-cols-\[minmax\(0,1fr\)_auto\][\s\S]*xl:grid-cols-\[minmax\(0,1fr\)_auto_auto\]/u, 'member rows should separate content, actions and chevron responsively');
  expectMatch(calendarRow, /aria-expanded=\{expanded\}[\s\S]*aria-controls=\{agendaPanelId\}/u, 'agenda toggle should expose its expanded state and controlled panel');
  expectMatch(calendarRow, /aria-label=\{`\$\{expanded \? 'Recolher' : 'Expandir'\} agenda de \$\{fullName\}`\}[\s\S]*ChevronUp[\s\S]*ChevronDown/u, 'members should expose understated, accessible expand and collapse controls');
  expectNoMatch(calendarRow, /Ver agenda|Ocultar agenda|bg-\[#00a83e\]/u, 'agenda trigger should not use the previous prominent labels or solid green button');
  expectMatch(calendarAgenda, /Semana[\s\S]*15 dias[\s\S]*Personalizado/u, 'agenda should offer compact date range filters');
  expectMatch(calendarAgenda, /if \(!hasConnection\) return/u, 'disconnected memberships should use a short contextual empty state');
  expectMatch(calendarEventRow, /grid-cols-\[3\.5rem_minmax\(0,1fr\)\][\s\S]*sm:grid-cols-\[3\.5rem_minmax\(0,1fr\)_auto\]/u, 'event rows should show date, content and status responsively');
});

test('responsive page components avoid unsupported breakpoints and character-by-character phone breaks', () => {
  expectNoMatch(dashboard, /\bxs:/u, 'Dashboard shell should use declared breakpoints');
  expectNoMatch(crmKanban, /\bxs:/u, 'CRM columns should use declared breakpoints');
  expectNoMatch(monitoring, /break-all/u, 'Monitoring phone values should keep natural breakpoints');
  expectMatch(calendarSummary, /grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3/u, 'calendar summary strip should stack on mobile and use three columns on desktop');
  expectMatch(calendarSummary, /aria-valuenow=\{progress\}/u, 'connected calendar summary should expose a real progress value');
  expectNoMatch(calendarSummary, /Agent Campo|Em desenvolvimento|bg-gradient/u, 'calendar summaries should omit the speculative Agent Campo card');
  expectMatch(calendar, /divide-y divide-slate-100/u, 'calendar members should render as divided rows in one surface');
});

