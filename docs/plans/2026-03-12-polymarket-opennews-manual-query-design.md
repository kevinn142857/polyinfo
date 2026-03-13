# Polymarket OpenNews Manual Query Design

## Goal

Add a manual query input to the popup so the user can search OpenNews with their own text while keeping the LLM-generated candidate query options visible and usable.

## UX

- Candidate query options remain visible.
- A `Custom query` input and `Search` button appear alongside them.
- Clicking a candidate query still runs that candidate.
- Typing a custom query and pressing `Search` or Enter runs the exact typed query.
- `Refresh` regenerates candidate options but keeps the manual input value.

## Data Flow

- No new background fetch path is needed.
- Manual input reuses the existing `PM_FETCH_NEWS_FOR_QUERY` message.
- The popup is responsible for tracking:
  - manual input value
  - selected query
  - loading state

## Constraints

- Manual input must not overwrite the candidate option list.
- Query execution should clearly show which query was actually used.
- Empty manual input should not submit.

## Testing

- Add a small popup unit test for manual query submission and refresh persistence.
- Keep existing background/content/manifest tests green.
