# Polymarket OpenNews Query Rewrite Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Simplify the LLM layer so it only rewrites the current Polymarket market into a better OpenNews search query and focus note.

**Architecture:** The popup still requests all data from the background worker. The background worker reads page context, asks an OpenAI-compatible chat-completions endpoint for a lightweight `{ query, focus }` rewrite, falls back to `title + slug` when needed, then queries OpenNews and returns the rewrite plus article results to the popup.

**Tech Stack:** Chrome Extension MV3, vanilla JavaScript, Chrome storage, Chrome tabs messaging, OpenAI-compatible chat completions, Node test runner.

---

### Task 1: Rewrite Background Tests Around Query Rewrite

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Modify: `/Users/kevin/Documents/PolyInfo/background.js`

**Step 1: Write the failing tests**

Change the background tests to require:
- successful LLM response returns a `rewrite` object with `query` and `focus`
- OpenNews uses `rewrite.query`
- fallback returns a simple rewrite object instead of the old structured intent

**Step 2: Run test to verify it fails**

Run: `node --test tests/background.test.js`
Expected: FAIL because the current code still returns `intent` with extra fields.

**Step 3: Write minimal implementation**

Simplify the LLM contract in `background.js` to:
- prompt for `{ query, focus }`
- normalize that smaller shape
- keep fallback logic

**Step 4: Run test to verify it passes**

Run: `node --test tests/background.test.js`
Expected: PASS

### Task 2: Simplify Popup Rendering

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/popup.html`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.js`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.css`

**Step 1: Write the minimal UI contract**

The popup should show:
- event title
- final query
- focus note
- fallback state
- article list

**Step 2: Remove heavier intent details**

Delete the fields that are no longer part of the rewrite model:
- topic
- entities
- time horizon
- rationale

**Step 3: Run syntax verification**

Run: `node --check popup.js`
Expected: PASS

### Task 3: Update Documentation

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/README.md`

**Step 1: Clarify what the LLM does**

Document that the LLM only rewrites the market into a better news search query.

**Step 2: Remove over-claiming**

Ensure the README does not imply chart reasoning, evidence mode, or final result interpretation.

### Task 4: Final Verification

**Files:**
- Verify only

**Step 1: Run automated verification**

Run:
- `node --test tests/background.test.js`
- `node --test tests/content.test.js`
- `node --test tests/manifest.test.js`
- `node --check background.js`
- `node --check popup.js`
- `node --check options.js`

**Step 2: Manual smoke test**

Reload the unpacked extension and verify:
- popup loads on a Polymarket event page
- popup shows a rewritten query and focus note
- popup still shows related articles
- fallback still works when the LLM output is invalid

Plan complete and saved to `/Users/kevin/Documents/PolyInfo/docs/plans/2026-03-12-polymarket-opennews-query-rewrite.md`.

This workspace is not a git repository, so commit steps from the standard workflow are not available here.
