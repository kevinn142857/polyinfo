# Polymarket OpenNews Query Rewrite Design

## Goal

Simplify the popup-based Polymarket extension so the LLM only rewrites the current market title into a better OpenNews search query. The extension should fetch related news only. It should not perform chart reasoning, evidence classification, or verdict generation.

## Scope

In scope:

- keep the popup-based extension architecture
- keep OpenNews and OpenAI-compatible settings
- use the LLM only for lightweight query rewrite
- query OpenNews with the rewritten query
- show the final query and a short focus note in the popup
- keep fallback behavior if the LLM fails

Out of scope:

- chart detection
- evidence-mode logic
- ranking interpretation
- subscription or streaming updates
- any final-answer reasoning about the prediction outcome

## Recommended Approach

Keep the existing `popup -> background -> content script` flow, but narrow the LLM contract from a structured intent object to a lightweight rewrite object:

```json
{
  "query": "final OpenNews search query",
  "focus": "short description of what the query is focusing on"
}
```

The background worker should:

1. read the active Polymarket event page context
2. ask the LLM to rewrite the event into a better news query
3. send that query to OpenNews
4. return the rewrite metadata and articles to the popup

This keeps the architecture simple, preserves the useful LLM step, and removes the parts that were drifting toward judgment or evidence analysis.

## Data Flow

1. User opens the popup.
2. Popup sends `PM_FETCH_ACTIVE_PAGE_NEWS`.
3. Background gets the active tab and page context.
4. Background validates OpenNews and LLM settings.
5. Background calls the OpenAI-compatible LLM with title, slug, and a short page-text excerpt.
6. LLM returns `{ query, focus }`.
7. Background sends `query` to OpenNews.
8. Popup renders:
   - market title
   - final query
   - focus note
   - related articles

## Fallback Strategy

If the LLM:

- fails to respond
- returns invalid JSON
- returns JSON without a usable `query`

then the background worker should fall back to a basic query built from:

- `title + slug`

In that case, the response should still include:

- `query`
- `focus`
- `fallbackUsed`
- `llmError`

The fallback `focus` should be short and explicit, for example:

- `Searching general news related to the market title and event slug.`

## Popup Changes

The popup should become simpler than the current structured-intent version.

Keep:

- event title
- final query
- a small `Focus` block
- fallback indicator
- article list

Remove the heavier fields:

- topic
- entities
- time horizon
- rationale

## Testing Strategy

Primary coverage should remain in `tests/background.test.js`:

- valid LLM response uses rewritten query
- fallback path uses `title + slug`
- missing LLM settings errors clearly
- OpenNews errors still surface cleanly

Secondary verification:

- `node --check background.js`
- `node --check popup.js`
- manual popup smoke test after reloading the unpacked extension

## Notes

This workspace is not a git repository, so the design can be saved but not committed here.
