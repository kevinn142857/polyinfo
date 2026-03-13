# Polymarket News Chart Markers Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Render popup-fetched news articles as hoverable time pins on the Polymarket chart and tighten query rewriting to noun-only search subjects.

**Architecture:** Keep popup as the search entrypoint, send successful search results to the content script, and render a lightweight absolute overlay above the chart. Tighten both LLM prompts and fallback extraction so search queries focus on noun-like subjects instead of market-resolution wording.

**Tech Stack:** Chrome MV3 extension, plain JavaScript, Node test runner

---

### Task 1: Add failing tests for noun-only fallback extraction

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`

**Step 1: Write the failing tests**

Cover:
- `Bitcoin Up or Down - 5 Minutes` falls back to `Bitcoin`
- fallback query options are centered on the extracted noun subject

**Step 2: Run test to verify it fails**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: FAIL because fallback extraction still includes market-condition wording.

**Step 3: Implement the minimum background changes**

Update noun extraction and fallback query helpers in `/Users/kevin/Documents/PolyInfo/background.js`.

**Step 4: Run test to verify it passes**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
Expected: PASS

### Task 2: Add failing content tests for chart marker rendering

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/content.test.js`

**Step 1: Write the failing tests**

Cover:
- content script accepts a render-markers message
- marker overlay is created outside the chart subtree
- pins are rendered for valid articles with timestamps

**Step 2: Run test to verify it fails**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js`
Expected: FAIL because the current content script only returns page context.

**Step 3: Implement the minimum content-side overlay**

Add chart detection, overlay root creation, pin rendering, and message handling.

**Step 4: Run test to verify it passes**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js`
Expected: PASS

### Task 3: Send fetched articles from popup to content script

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/popup.js`

**Step 1: Write or extend a failing popup test if needed**

Cover:
- successful query execution triggers page marker rendering side effect

**Step 2: Run targeted test to verify it fails**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
Expected: FAIL if the side effect is not wired.

**Step 3: Implement the minimum popup-side bridge**

After successful article fetch, send a message to the active tab content script with selected query and articles.

**Step 4: Run targeted test to verify it passes**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
Expected: PASS

### Task 4: Run full verification

**Files:**
- Test: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/content.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/popup.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/manifest.test.js`

**Step 1: Run full regression suite**

Run:
- `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
- `node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js`
- `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
- `node --test /Users/kevin/Documents/PolyInfo/tests/manifest.test.js`
- `node --check /Users/kevin/Documents/PolyInfo/background.js`
- `node --check /Users/kevin/Documents/PolyInfo/content.js`
- `node --check /Users/kevin/Documents/PolyInfo/popup.js`

Expected: PASS
