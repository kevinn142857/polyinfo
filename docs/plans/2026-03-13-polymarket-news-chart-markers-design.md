# Polymarket News Chart Markers Design

## Goal

After the popup fetches related OpenNews articles, render lightweight news pins over the Polymarket price chart. Each pin should align horizontally by article time, and hovering it should show the article title, source, time, and summary. At the same time, tighten query rewriting so the LLM and fallback logic extract noun-like search subjects instead of market resolution language.

## UX

- The popup still drives search.
- After a successful query, the current tab receives the fetched article list.
- The page renders a transparent overlay above the chart with small pins.
- Hovering a pin shows a compact tooltip with article details.
- Pins disappear or update when a new popup query runs.

## Rendering Approach

- Content script owns chart annotations.
- It appends a single fixed-position root to `document.body`, avoiding mutations inside the host chart subtree.
- The overlay is positioned to the detected chart surface bounds.
- Pin `x` positions are derived from article timestamps.
- If a chart time range can be inferred from visible axis labels, use it.
- Otherwise, fall back to the min/max article timestamps for that result set.
- Pin `y` is intentionally fixed near the top of the chart drawing area for stability in this first version.

## Query Rewrite Rules

- If the title contains a quoted subject, use only that subject.
- Otherwise, prefer noun-like subjects:
  - asset names like `Bitcoin`, `BTC`
  - named people, organizations, products, or events
- Drop market-condition and resolution language:
  - `will`, `whether`, `up`, `down`, `reach`, `by March 15`, `5 minutes`, `yes/no`
- Fallback logic should follow the same rule so behavior stays sane even if LLM output is bad.

## Data Flow

- Popup calls background for query options or query execution as it does today.
- On successful `PM_FETCH_NEWS_FOR_QUERY`, popup also sends the returned articles and selected query to the active tab content script.
- Content script handles:
  - chart discovery
  - overlay lifecycle
  - pin rendering
  - tooltip rendering

## Constraints

- Keep the overlay outside the chart DOM subtree to reduce hydration risk.
- Do not auto-query on page load.
- Use minimal heuristics for chart detection and timeline inference.
- If no chart is found, fail silently on the page and keep popup results working.

## Testing

- Add content-script tests for:
  - noun extraction fallback
  - article marker rendering message handling
  - x-position mapping behavior
- Add background tests for:
  - noun-only fallback query extraction
  - noun-biased query option generation fallback
