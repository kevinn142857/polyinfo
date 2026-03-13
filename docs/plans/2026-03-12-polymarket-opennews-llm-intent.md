# Polymarket OpenNews LLM Intent Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an OpenAI-compatible LLM step that converts the current Polymarket event into a structured news-search intent before calling OpenNews.

**Architecture:** The popup still requests all data from the background worker. The background worker now reads page context, calls an OpenAI-compatible chat-completions endpoint for a structured intent, falls back to a basic query if needed, then queries OpenNews and returns both the intent and the articles to the popup.

**Tech Stack:** Chrome Extension MV3, vanilla JavaScript, Chrome storage, Chrome tabs messaging, OpenAI-compatible chat completions, Node test runner.

---

### Task 1: Add Failing Background Tests For LLM Intent

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Modify: `/Users/kevin/Documents/PolyInfo/background.js`

**Step 1: Write the failing tests**

Add tests for:
- successful LLM intent generation uses `intent.query` for OpenNews
- invalid LLM response falls back to `title + slug`
- missing LLM settings returns a clear configuration error

**Step 2: Run test to verify it fails**

Run: `node --test tests/background.test.js`
Expected: FAIL because background flow does not yet call any LLM or require LLM settings.

**Step 3: Write minimal implementation**

Add just enough code in `background.js` to:
- read LLM settings
- call the OpenAI-compatible endpoint
- normalize structured intent
- fall back cleanly when needed

**Step 4: Run test to verify it passes**

Run: `node --test tests/background.test.js`
Expected: PASS

### Task 2: Extend Options Storage For LLM Settings

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/options.html`
- Modify: `/Users/kevin/Documents/PolyInfo/options.js`
- Modify: `/Users/kevin/Documents/PolyInfo/options.css`

**Step 1: Add the new settings fields**

Add UI for:
- `LLM base URL`
- `LLM API key`
- `LLM model`

Keep the existing OpenNews token field.

**Step 2: Update load/save logic**

Persist all four settings in `chrome.storage.local`.

**Step 3: Keep token test behavior stable**

The existing OpenNews token test should continue working without requiring a full end-to-end popup load.

**Step 4: Run syntax verification**

Run: `node --check options.js`
Expected: PASS

### Task 3: Return Intent Data To The Popup

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/popup.html`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.js`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.css`

**Step 1: Add a compact intent card**

Render:
- topic
- query
- entities
- time horizon
- rationale
- fallback state

**Step 2: Update popup rendering**

Make the popup display:
- loading
- error
- success with intent and articles
- success with fallback marker when LLM had to be bypassed

**Step 3: Keep layout compact**

Do not turn the popup into a verbose debug console. Show only the most useful intent information.

**Step 4: Run syntax verification**

Run: `node --check popup.js`
Expected: PASS

### Task 4: Update Documentation

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/README.md`

**Step 1: Document required configuration**

Update setup instructions so the user knows they now need:
- OpenNews token
- OpenAI-compatible LLM base URL
- OpenAI-compatible LLM API key
- model name

**Step 2: Document the new flow**

Describe the sequence:
- page context extraction
- LLM intent generation
- OpenNews query
- popup rendering

### Task 5: Final Verification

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
- options page saves all settings
- popup loads on a Polymarket event page
- popup shows search intent data
- fallback still returns articles when the LLM response is invalid

Plan complete and saved to `/Users/kevin/Documents/PolyInfo/docs/plans/2026-03-12-polymarket-opennews-llm-intent.md`.

This workspace is not a git repository, so commit steps from the standard workflow are not available here.
