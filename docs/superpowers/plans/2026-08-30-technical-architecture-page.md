# Technical Architecture Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task.

**Goal:** Add one standalone architecture showcase page for 欢乐键旅, with runnable timing, judgement, and DOM-render stress demos.

**Architecture:** One dependency-free HTML file holds semantic sections, CSS, and small isolated JavaScript controllers. A Node test reads the file and verifies the required contracts. No game runtime code changes.

**Tech Stack:** HTML, CSS, browser APIs, Mermaid CDN with visible fallback, Node test runner.

**Spec:** docs/superpowers/specs/2026-08-30-technical-architecture-page-design.md

## Global Constraints

- Create architecture.html under 交付文件; do not alter app, lib, or game gameplay code.
- Use real current project windows: Perfect ±70ms, Great ±150ms, Miss after ±300ms.
- Each demo keeps its own state and timer; controls cannot affect another demo.
- FPS, timing, latency, and optional memory values must be measured in the browser. CPU is labelled as a frame-time proxy.
- Mermaid must have a readable plain-text fallback if the CDN is unavailable.
- Do not fabricate mobile or device benchmark results. Compatibility rows are a test checklist until tested on hardware.

## Task 1: Add the executable page contract first

**Files:** Create tests/architecture-page.test.mjs and 交付文件/architecture.html.

1. Write a Node test asserting the page file exists and contains section IDs: architecture, algorithms, demos, performance, and adr.
2. Add failing assertions for three distinct demo roots and required accessible buttons and range inputs.
3. Run the targeted test; confirm it fails because the page does not exist.
4. Create the minimal HTML shell, title Technical Architecture, all section placeholders, and one demo root per demo.
5. Run the same test and confirm it passes.
6. Commit only these files with message: test: add architecture page contract.

## Task 2: Render system architecture and explain three algorithms

**Files:** Modify 交付文件/architecture.html and tests/architecture-page.test.mjs.

1. Extend the test with the supplied Mermaid nodes and styles, plus visible fallback text; run it red.
2. Add Mermaid graph, non-blocking CDN initialization, fallback element, and compact legend.
3. Add audio-clock formula and executable JavaScript excerpt.
4. Add judgement window visualization with score/combo formula, plus note-table-to-lane conversion and difficulty curve.
5. Run test and git diff --check; commit: feat: document architecture and algorithms.

## Task 3: Build independent sync and judgement demos

**Files:** Modify 交付文件/architecture.html and tests/architecture-page.test.mjs.

1. Add tests for startSyncDemo, judgeOffset, histogram, judgement controls, combo output, and a miss result; run red.
2. Implement sync demo using performance.now as rendering measurement and a simulated audio clock. Show signed error, P95, and 120-sample histogram. Add normal, delayed, and heavy-load presets.
3. Implement judgeOffset(offsetMs) with 70, 150, and 300ms boundaries. Range, quick buttons, and rapid-click control update only demo 2 score and combo.
4. On visibilitychange, pause display sampling and resume without accumulating a false gap.
5. Run tests and inspect via local browser server; commit: feat: add timing and judgement demos.

## Task 4: Build measured DOM stress demo and performance panel

**Files:** Modify 交付文件/architecture.html and tests/architecture-page.test.mjs.

1. Add tests for 100, 500, and 1000 note controls; pool and culling toggles; FPS and memory labels; run red.
2. Implement a DOM-note renderer. With pooling enabled reuse nodes; with culling enabled render at most 120 visual notes and add a ponytail comment describing the ceiling.
3. Measure frame intervals for two seconds; report average FPS, P95 frame time, active nodes, and performance.memory only when browser supplies it.
4. Add table labelling FPS/memory as live measurements, CPU as frame-time proxy, and device comparison as pending hardware verification.
5. Run tests and browser interactions; commit: feat: add architecture stress metrics.

## Task 5: Add ADR, verify boundaries, prepare delivery

**Files:** Modify 交付文件/architecture.html and tests/architecture-page.test.mjs.

1. Add test assertions for three ADR headings and four compatibility checklist targets; run red.
2. Add ADR cards explaining H5, Pointer Events, and single-file delivery.
3. Add agreed functional, compatibility, performance, and boundary checklists; physical-device items remain unchecked until executed.
4. Start local static server, verify Mermaid or fallback, all demos, 1000-note run, rapid changes, and 390x844 viewport.
5. Run full tests, lint, and git diff --check. Record pre-existing lint failure separately.
6. Commit: docs: finalize architecture showcase verification.

## Final Verification

- Run targeted architecture-page test, full npm test, npm run lint, and git diff --check.
- Browser: load page, activate all three demos, change min/max tuning values, hide/show page, and run 1000 notes.
- Browser: check no horizontal overflow at 390x844.
- Confirm no source files outside the planned page and test files changed.
