# PolyInfo

PolyInfo is a Chrome extension for Polymarket event pages. It helps you pull related OpenNews articles for the current market, try a few query options, and project timestamped news markers back onto the page.

## Features

- Reads the current `polymarket.com/event/...` page.
- Extracts a market-aware news search query with an OpenAI-compatible LLM.
- Shows multiple suggested queries in the popup.
- Supports manual query input alongside LLM suggestions.
- Caches both suggested queries and news results for 4 hours.
- Projects timestamped news markers onto the Polymarket page.
- Displays AI score directly inside each marker.
- Opens a hover card for each news item and lets you click through to the source article.

## How It Works

1. Open a Polymarket event page.
2. Click the extension icon.
3. Pick one of the suggested queries, or type your own.
4. The popup fetches related OpenNews articles.
5. Matching news items appear as markers on the Polymarket page:
   - Below the chart time axis when a chart is present.
   - Below the page title when no chart is available.

The extension does not attempt to resolve markets or predict outcomes. It only helps surface related news.

## Installation

1. Open Chrome and go to `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository folder.

## Configuration

Open the extension options page and configure:

- `OpenNews token`
- `LLM base URL`
- `LLM API key`
- `LLM model`

If you do not configure the LLM, the popup still works in manual-search mode.

To get an OpenNews token, go to [6551.io/mcp](https://6551.io/mcp).

## Popup Behavior

- Suggested queries are generated once and cached for 4 hours.
- News results for each query are cached for 4 hours.
- Clicking **Refresh** bypasses cache and forces a new fetch.
- Manual search is always available and shown alongside LLM-generated suggestions.

## Marker Behavior

- Marker position is based on article timestamp.
- Marker background color changes with AI score band.
- Marker label shows the AI score directly.
- Hovering a marker opens a news card below the marker.
- You can move the mouse from the marker onto the card without it immediately closing.
- Clicking a marker opens the linked article in a new tab.

## Local Verification

The current test suite covers:

- page context extraction
- query generation and news fetch coordination
- popup interactions
- marker rendering and tooltip behavior

Useful commands:

```bash
/usr/local/bin/node --test /Users/kevin/Documents/PolyInfo/tests/background.test.js
/usr/local/bin/node --test /Users/kevin/Documents/PolyInfo/tests/content.test.js
/usr/local/bin/node --test /Users/kevin/Documents/PolyInfo/tests/popup.test.js
/usr/local/bin/node --test /Users/kevin/Documents/PolyInfo/tests/manifest.test.js
/usr/local/bin/node --check /Users/kevin/Documents/PolyInfo/background.js
/usr/local/bin/node --check /Users/kevin/Documents/PolyInfo/content.js
/usr/local/bin/node --check /Users/kevin/Documents/PolyInfo/popup.js
/usr/local/bin/node --check /Users/kevin/Documents/PolyInfo/options.js
```

## Repository Layout

- `manifest.json`: MV3 extension manifest
- `background.js`: query suggestion, caching, OpenNews requests, popup coordination
- `content.js`: page parsing and in-page news markers
- `popup.html`, `popup.js`, `popup.css`: popup UI
- `options.html`, `options.js`, `options.css`: settings UI
- `tests/`: regression tests

## Packaging

A local zip package is available at:

- `polyinfo-extension-20260313-120650.zip`

To create a fresh package:

```bash
cd /Users/kevin/Documents/PolyInfo
zip -r polyinfo-extension.zip . -x '*.git*' -x '*.DS_Store' -x '*.zip'
```

## GitHub

Repository:

- [github.com/kevinn142857/polyinfo](https://github.com/kevinn142857/polyinfo)
