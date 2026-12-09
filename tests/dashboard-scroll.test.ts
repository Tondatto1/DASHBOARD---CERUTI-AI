import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dashboard = readFileSync(new URL('../src/components/Dashboard.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('Dashboard has one touch-scrollable mobile content area and keeps the sidebar profile at the bottom', () => {
  assert.match(app, /authState\.status === "authenticated" \? "relative h-dvh overflow-hidden"/);
  assert.match(app, /className=\{authState\.status === "authenticated" \? "h-full min-h-0" : undefined\}/);
  assert.match(dashboard, /h-dvh min-h-0 w-full flex-col overflow-hidden[\s\S]*lg:h-full lg:flex-row/);
  assert.match(dashboard, /bg-white border-r border-slate-200 flex h-full min-h-0 flex-col/);
  assert.match(dashboard, /nav className=\{`flex-1 min-h-0 overflow-y-auto/);
  assert.match(dashboard, /p-4 border-t border-slate-100 items-center flex justify-between shrink-0 mt-auto/);
  assert.match(dashboard, /main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"/);
  assert.match(dashboard, /min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-auto touch-pan-y/);
  assert.match(dashboard, /className="p-4 border-t border-slate-100 items-center flex justify-between shrink-0 mt-auto"/);
  assert.doesNotMatch(dashboard, /pb-28/);
});
