# Polymarket OpenNews LLM Intent Design

## Goal

Extend the popup-based Polymarket extension so that, after reading the current event page, it first asks an OpenAI-compatible LLM what kind of news should be searched. The LLM returns a structured news intent, and the extension uses that intent to query OpenNews.

## Scope

In scope:

- OpenAI-compatible LLM settings in the options page
- background flow that builds a structured news intent before OpenNews lookup
- popup display for the LLM-generated intent
- fallback behavior when the LLM fails or returns invalid data
- automated coverage for the new background behavior

Out of scope:

- changing the content-script extraction model
- page injection or overlay UI
- multi-provider LLM routing
- ranking or reranking OpenNews results with the LLM

## Recommended Approach

Use the existing popup -> background -> content-script architecture and insert one extra step in the background worker:

1. read page context from the active Polymarket event page
2. ask the configured OpenAI-compatible LLM for a structured news-search intent
3. use the returned `query` field to search OpenNews
4. render both the intent and the article results in the popup

This keeps all API keys inside the extension background worker, avoids adding new moving parts to the popup, and makes the new behavior easy to unit test.

## Settings

The extension will store these settings in `chrome.storage.local`:

- `opennewsToken`
- `llmBaseUrl`
- `llmApiKey`
- `llmModel`

The LLM request target will be:

- `POST {llmBaseUrl}/chat/completions`

The implementation should normalize `llmBaseUrl` so either `https://host/v1` or `https://host/v1/` works.

## LLM Output Contract

The background worker should ask the LLM to return a JSON object with this shape:

```json
{
  "topic": "core news topic for the prediction market",
  "entities": ["people", "companies", "countries", "assets"],
  "time_horizon": "short | medium | long",
  "query": "final OpenNews search query",
  "rationale": "why this query should surface relevant news"
}
```

Only `query` is required for the extension to continue. The other fields are for transparency in the popup and debugging.

## Data Flow

1. User opens the popup.
2. Popup requests `PM_FETCH_ACTIVE_PAGE_NEWS`.
3. Background reads the active tab and page context from the content script.
4. Background validates the page and settings.
5. Background sends the page title, slug, and supporting page text to the LLM.
6. Background parses and normalizes the returned intent.
7. Background uses `intent.query` to call OpenNews.
8. Popup renders:
   - event title
   - final search query
   - structured intent
   - related articles

## Fallback Strategy

The extension should remain usable even when the LLM fails.

If the LLM:

- times out
- returns non-JSON text
- returns JSON without a usable `query`

then the background worker should fall back to the existing basic query strategy:

- `title + slug`

The returned payload should include a `fallbackUsed` flag and a lightweight error summary so the popup can surface what happened without failing the entire request.

## Error Handling

Hard failures:

- current tab is not a Polymarket event page
- OpenNews token is missing
- LLM configuration is missing
- OpenNews request fails

Soft failures:

- LLM request fails
- LLM output is invalid

Soft failures should continue with fallback query generation instead of aborting the whole popup flow.

## Popup Changes

Add a compact `Search intent` block above the news list that shows:

- `topic`
- `query`
- `entities`
- `time_horizon`
- `rationale`
- `fallbackUsed`

This should stay small and readable. The popup remains a utility surface, not a debugger console.

## Testing Strategy

Primary automated coverage should stay in `tests/background.test.js`:

- valid LLM response drives the OpenNews query
- invalid LLM response falls back to `title + slug`
- missing LLM config returns a clear error
- OpenNews failure still surfaces a readable error

Secondary verification:

- `node --check` on updated scripts
- manual popup smoke test after reloading the unpacked extension

## Notes

This workspace is not a git repository, so the design can be saved but not committed here.
