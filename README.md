# Polymarket OpenNews Popup

A small Chrome extension that reads the current Polymarket event page and shows related OpenNews articles in the extension popup.

## What it does

- reads the active Polymarket event page
- extracts the event title, slug, and supporting page text
- asks an OpenAI-compatible LLM to rewrite the market into a better OpenNews search query
- queries OpenNews with the rewritten query
- renders the results in the extension popup

The extension does not inject any visible UI into the Polymarket page.

## Install

1. Open Chrome.
2. Go to `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select this extension folder.

## Configure

Open the extension options page and save:

- OpenNews token
- OpenAI-compatible LLM base URL
- OpenAI-compatible LLM API key
- OpenAI-compatible model name

## Notes

- This is fully client-side. There is no backend proxy.
- The OpenNews token and LLM settings are stored in Chrome local storage.
- OpenNews coverage is strongest for crypto and macro-adjacent events.
- If the LLM returns invalid output, the extension falls back to a basic query built from the event title and slug.
- The extension only fetches related news. It does not try to classify the market, judge resolution evidence, or predict the final outcome.

## File map

- `manifest.json` - MV3 manifest
- `background.js` - popup, query rewrite, and OpenNews coordination
- `content.js` - active page context extraction
- `popup.html/js/css` - popup UI
- `options.html/js/css` - OpenNews and LLM settings
