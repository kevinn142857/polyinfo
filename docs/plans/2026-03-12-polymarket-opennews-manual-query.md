# Polymarket OpenNews Manual Query Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a manual query input to the popup while keeping the generated query options available.

**Architecture:** The popup will gain a small `Custom query` form and submit manual searches through the existing `PM_FETCH_NEWS_FOR_QUERY` background message. Candidate options and manual input will coexist without overwriting each other.

**Tech Stack:** Chrome MV3 extension, plain JavaScript, Node test runner

---

### Task 1: Add a failing popup test for manual query submission

**Files:**
- Create: `/Users/kevin/Documents/PolyInfo/tests/popup.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/popup.test.js`

**Step 1: Write the failing test**

Cover:
- clicking `Search` with a manual query sends `PM_FETCH_NEWS_FOR_QUERY`
- refresh does not clear the manual query input

**Step 2: Run test to verify it fails**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
Expected: FAIL because the popup has no manual input path yet.

**Step 3: Implement the minimum helpers/UI logic**

Add only enough code for the tests to pass.

**Step 4: Run test to verify it passes**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
Expected: PASS

### Task 2: Add manual input UI to the popup

**Files:**
- Modify: `/Users/kevin/Documents/PolyInfo/popup.html`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.css`
- Modify: `/Users/kevin/Documents/PolyInfo/popup.js`

**Step 1: Add a `Custom query` input and button**

Make it visually parallel to the generated query options.

**Step 2: Wire manual submission**

Manual search should:
- submit on button click
- submit on Enter
- use the exact typed string
- keep generated options unchanged

**Step 3: Preserve input across refresh**

Refreshing options should not wipe the current manual query text.

### Task 3: Run verification

**Files:**
- Test: `/Users/kevin/Documents/PolyInfo/tests/popup.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/background.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/content.test.js`
- Test: `/Users/kevin/Documents/PolyInfo/tests/manifest.test.js`

**Step 1: Run popup test**

Run: `node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js`
Expected: PASS

**Step 2: Run regression tests**

Run:
- `node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js`
- `node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js`
- `node --test /Users/kevin/Documents/PolyInfo/tests/manifest.test.js`
- `node --check /Users/kevin/Documents/PolyInfo/popup.js`

Expected: PASS
