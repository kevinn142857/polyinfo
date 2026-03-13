# Polymarket OpenNews Popup Design

## Goal

Replace the existing page-injection extension with a smaller popup-based extension that:

- reads the current Polymarket event page
- queries OpenNews for related articles
- renders results inside the extension popup

The new version must not inject any visible UI into the Polymarket page.

## Scope

In scope:

- popup UI
- lightweight page context extraction from the active Polymarket tab
- OpenNews request flow
- local options page for OpenNews token storage and connection test
- clear empty/error/loading states

Out of scope:

- chart overlays
- GPT/OpenAI analysis
- Polymarket probability history
- DOM mutation or page styling injection

## Architecture

The extension is split into three parts:

1. `popup`
   Displays state, triggers refresh, and renders article results.

2. `content script`
   Runs only on Polymarket pages and extracts page context on request. It does not inject UI or modify page layout.

3. `background service worker`
   Coordinates popup requests, gets page context from the active tab, reads stored settings, calls OpenNews, and returns normalized results.

## Data Flow

1. User clicks the extension icon.
2. Popup loads and immediately requests news.
3. Background locates the active tab and validates it.
4. Background sends `PM_GET_PAGE_CONTEXT` to the content script.
5. Content script returns:
   - `url`
   - `slug`
   - `title`
   - `pageText`
   - `isPolymarketEvent`
6. Background builds a simple OpenNews query from `title` and `slug`.
7. Background calls `POST /open/news_search`.
8. Popup renders normalized results.

## Extraction Strategy

The content script will prefer stable, low-risk sources:

- slug from `location.pathname`
- event title from `h1`
- fallback title from `meta[property="og:title"]` or `document.title`
- supporting text from `main.innerText`

The extracted `pageText` will be trimmed to a small length to avoid oversized payloads.

## Error Handling

Popup states:

- loading
- invalid page
- missing token
- no results
- request failed
- success

The popup should explain the issue directly and keep a `Refresh` button available.

## File Changes

- `manifest.json`
  Add popup entry and simplify content-script scope.
- `popup.html`
  New popup shell.
- `popup.js`
  Popup controller and rendering.
- `popup.css`
  Popup styling.
- `content.js`
  Replace page injection logic with page-context extraction only.
- `background.js`
  Replace bundle assembly logic with popup/OpenNews coordination only.
- `options.html`, `options.js`, `options.css`
  Simplify to OpenNews token config and token test only.

## Testing Strategy

- manifest test for popup and host matching
- content test for context extraction and Polymarket page detection
- background test for:
  - missing token
  - invalid page
  - successful OpenNews request normalization
  - OpenNews error propagation

## Notes

This workspace is not a git repository, so the design can be saved but not committed here.
