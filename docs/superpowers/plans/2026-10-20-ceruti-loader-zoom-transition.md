# Ceruti Loader Zoom Transition Implementation Plan

> **For agentic workers:** Follow the existing project workflow and complete each step in order.

**Goal:** Replace the dotted loader mark with the original Ceruti symbol and use a readiness-triggered zoom and fade exit.

**Architecture:** Keep `App.tsx` session and initial-data gating unchanged. `BrandLoadingScreen` will display the local brand asset at reduced scale while waiting, then Motion's existing `AnimatePresence` will scale and fade it out when the real readiness condition removes the overlay. Reduced-motion users will receive a short fade without zoom.

**Tech Stack:** React, Motion, CSS, Node test runner, Vite.

**Spec:** User request, “Ceruti Dashboard — Redesign da animação de loading”.

## Global Constraints

- Preserve authentication, routes, session, organization selection, data loading, and Dashboard behavior.
- Keep the original Ceruti mark and existing brand colors.
- Do not add a dependency or artificial readiness delay.
- Respect `prefers-reduced-motion`; avoid a loop after readiness.
- Do not commit, push, or deploy; preserve preexisting worktree changes.

## Review Focus

- Fast session/data resolution must not flash between loader and Dashboard.
- Slow data resolution must keep the accessible loading overlay visible.
- Exit must start only when existing readiness state is complete and remain mounted through the transition.
- Reduced motion must avoid the zoom while keeping a clear transition.

## Tasks

- [x] Update loader tests to require the original asset, readiness-driven exit, and reduced-motion behavior; run them to confirm RED.
- [x] Replace point generation/looping with a reduced-scale original symbol and zoom/fade exit using the existing Motion presence lifecycle.
- [x] Run focused loading tests, TypeScript, Vite build, and `git diff --check`; inspect changed paths and preserve unrelated worktree edits.
