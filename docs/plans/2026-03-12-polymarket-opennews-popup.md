# Polymarket OpenNews Popup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the current overlay-based extension with a popup-only extension that reads the active Polymarket event page and shows related OpenNews articles.

**Architecture:** The popup asks the background worker for news. The background worker requests page context from a lightweight content script, builds an OpenNews query, and returns normalized results to the popup. The page itself is never modified visually.

**Tech Stack:** Chrome Extension MV3, vanilla JavaScript, Chrome storage, Chrome tabs messaging, Node test runner.

---

### Task 1: Lock The Manifest Contract

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/manifest.test.js`
- Modify: `/Users/kevin/Documents/PolyInfo/manifest.json`

**Step 1: Write the failing test**

Extend the manifest test to require:
- `action.default_popup === "popup.html"`
- content script matches:
  - `https://polymarket.com/*`
  - `https://www.polymarket.com/*`
- no content-script CSS injection

**Step 2: Run test to verify it fails**

Run: `node --test tests/manifest.test.js`

**Step 3: Write minimal implementation**

Update `manifest.json` to:
- add `action.default_popup`
- keep the Polymarket host matches
- remove `css` from the content-script entry
- add only the permissions needed for popup/background messaging

**Step 4: Run test to verify it passes**

Run: `node --test tests/manifest.test.js`

### Task 2: Replace Content Script With Page Context Extraction

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/content.test.js`
- Modify: `/Users/kevin/Documents/PolyInfo/content.js`

**Step 1: Write the failing tests**

Add tests for:
- valid Polymarket event page returns `isPolymarketEvent: true`
- slug extraction from `/event/<slug>`
- title extraction prefers page heading
- non-event page returns `isPolymarketEvent: false`

**Step 2: Run test to verify it fails**

Run: `node --test tests/content.test.js`

**Step 3: Write minimal implementation**

Rewrite `content.js` into a message-only script that:
- listens for `PM_GET_PAGE_CONTEXT`
- returns normalized page context
- does not inject DOM

**Step 4: Run test to verify it passes**

Run: `node --test tests/content.test.js`

### Task 3: Rewrite Background Flow Around OpenNews Lookup

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Modify: `/Users/kevin/Documents/PolyInfo/background.js`

**Step 1: Write the failing tests**

Cover:
- missing token returns a clear settings error
- invalid tab/page returns a clear page error
- successful lookup normalizes article items
- OpenNews failure returns a readable error

**Step 2: Run test to verify it fails**

Run: `node --test tests/background.test.js`

**Step 3: Write minimal implementation**

Rewrite `background.js` to:
- read settings
- locate active tab
- request page context from content script
- build simple OpenNews query from title and slug
- call OpenNews
- normalize result items for popup rendering
- keep options-page token test support

**Step 4: Run test to verify it passes**

Run: `node --test tests/background.test.js`

### Task 4: Add The Popup UI

**Files:**
- Create: `/Users/kevin/Documents/PolyInfo/popup.html`
- Create: `/Users/kevin/Documents/PolyInfo/popup.js`
- Create: `/Users/kevin/Documents/PolyInfo/popup.css`

**Step 1: Write the minimal UI contract**

Popup must include:
- header/title
- status area
- refresh button
- settings button
- results list container

**Step 2: Implement popup behavior**

`popup.js` should:
- request news on load
- render loading, error, empty, and success states
- allow refresh
- open options page on settings click

**Step 3: Keep styling intentionally simple**

Use a compact popup layout sized for a browser action popup. No shared page styles.

**Step 4: Verify manually**

Reload unpacked extension and open the popup on:
- a valid Polymarket event page
- a non-Polymarket page

### Task 5: Simplify The Options Page

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/options.html`
- Modify: `/Users/kevin/Documents/PolyInfo/options.js`
- Modify: `/Users/kevin/Documents/PolyInfo/options.css`

**Step 1: Remove old OpenAI/GPT controls**

Keep:
- OpenNews token field
- save/reset actions
- test button
- status/debug output

**Step 2: Update save/load logic**

Make settings store only the fields still used by the new extension.

**Step 3: Verify manually**

Confirm token save and test still work.

### Task 6: Final Verification

**Files:**
- Verify only

**Step 1: Run automated verification**

Run:
- `node --test tests/manifest.test.js`
- `node --test tests/content.test.js`
- `node --test tests/background.test.js`
- `node --check content.js`
- `node --check background.js`
- `node --check popup.js`
- `node --check options.js`

**Step 2: Manual smoke test**

Reload the unpacked extension and confirm:
- popup opens
- popup auto-loads on Polymarket event pages
- popup reports invalid page elsewhere
- refresh works
- settings opens

Plan complete and saved to `/Users/kevin/Documents/PolyInfo/docs/plans/2026-03-12-polymarket-opennews-popup.md`.

Two execution options:

1. Subagent-Driven (this session) - I implement task-by-task here with review between tasks
2. Parallel Session (separate) - open a new session and execute from the plan

This workspace is not a git repository, so commit steps from the standard workflow are not available here.
