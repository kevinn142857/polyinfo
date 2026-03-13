# Polymarket OpenNews Query Options Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Change the popup so it first shows several candidate OpenNews queries and only fetches articles after the user clicks one.

**Architecture:** The background script will split option generation and article fetching into two message handlers. The popup will load query options on open, render them as buttons, and fetch OpenNews only for the selected option.

**Tech Stack:** Chrome MV3 extension, plain JavaScript, Node test runner

---

### Task 1: Add failing background tests for query options

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`

**Step 1: Write the failing test**

Add tests for:
- fetching active page query options from the LLM
- fetching news for a user-selected query
- quoted-subject-first option behavior

**Step 2: Run test to verify it fails**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: FAIL because the new message handlers and option-normalization flow do not exist yet.

**Step 3: Write minimal implementation**

Add the smallest background changes needed to satisfy the new tests.

**Step 4: Run test to verify it passes**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: PASS

### Task 2: Implement query-option background handlers

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/background.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`

**Step 1: Add option-generation flow**

Introduce:
- `PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS`
- `PM_FETCH_NEWS_FOR_QUERY`
- option-building helpers
- LLM prompt/output parsing for multiple options

**Step 2: Keep fallback logic deterministic**

Make sure quoted-subject fallback stays first and subject-focused.

**Step 3: Run focused tests**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: PASS

### Task 3: Update popup to render options before fetching news

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/popup.html`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.js`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.css`

**Step 1: Render option list UI**

Add an options section with clickable buttons/cards and an active selection state.

**Step 2: Change popup flow**

- load options on open
- fetch articles only after click
- make refresh regenerate options

**Step 3: Keep status handling simple**

Support:
- loading options
- choose an option
- loading articles
- no articles
- error

**Step 4: Run syntax checks**

Run:
- `node --check /Users/kevin/Documents/PolyInfo/popup.js`
- `node --check /Users/kevin/Documents/PolyInfo/background.js`
Expected: PASS

### Task 4: Run regression verification

**Files:**
- Modify: none
- Test: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/content.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/manifest.test.js`

**Step 1: Run background tests**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: PASS

**Step 2: Run content tests**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js`
Expected: PASS

**Step 3: Run manifest tests**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/manifest.test.js`
Expected: PASS

**Step 4: Report final verification**

Summarize the passing commands and note that browser-side popup interaction still needs manual smoke testing.
