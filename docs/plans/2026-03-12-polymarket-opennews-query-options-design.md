# Polymarket OpenNews Query Options Design

## Goal

Change the popup flow from "auto-run a single query" to "show several candidate queries first, then let the user choose which one to run against OpenNews".

## Scope

- Keep the extension popup-only.
- Keep the content script read-only.
- Keep the LLM responsible only for query rewriting.
- Do not add ranking/evidence reasoning.
- Do not auto-fetch news on popup open.

## UX

When the popup opens:

1. Read the active Polymarket event page.
2. Ask the LLM for a small set of query options.
3. Show those options as clickable buttons/cards.
4. After the user clicks one option, fetch related OpenNews articles for that exact query.

`Refresh` regenerates the candidate queries instead of re-running a news search.

## Query Option Rules

- LLM returns a short list of candidate queries with a small explanation (`focus`).
- If the title contains a quoted subject, the generated options must stay centered on that subject.
- The first option should be the exact quoted subject when present.
- Platform/ranking/resolution words should be excluded from subject-first options.
- If the LLM fails, the extension falls back to deterministic options built from the page title/slug.

## Architecture

### Background

Add two separate flows:

- `PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS`
  Reads the active page, validates settings, asks the LLM for query options, normalizes them, and returns them to the popup.
- `PM_FETCH_NEWS_FOR_QUERY`
  Accepts a chosen query and returns normalized OpenNews results for that query.

### Popup

- Load and render query options on open.
- Do not render articles until the user clicks a query option.
- Show which option is active during and after the search.
- Keep status messaging simple: loading options, choose an option, loading news, no results, error.

## Data Shape

The popup will consume:

```json
{
  "page": {
    "title": "..."
  },
  "options": [
    {
      "query": "\"The Epstein Files\"",
      "focus": "Search directly for news about The Epstein Files."
    }
  ],
  "fallbackUsed": false,
  "llmError": null
}
```

The news fetch will consume:

```json
{
  "query": "\"The Epstein Files\""
}
```

and return:

```json
{
  "query": "\"The Epstein Files\"",
  "articles": []
}
```

## Testing

- Add background tests for query-option generation and click-to-query fetching.
- Keep quoted-subject priority covered.
- Keep existing content/manifest tests green.
- Use syntax checks for popup/background scripts after implementation.
