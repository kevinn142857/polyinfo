const statusCard = document.getElementById("status-card");
const statusTitle = document.getElementById("status-title");
const statusText = document.getElementById("status-text");
const metaCard = document.getElementById("meta-card");
const optionsCard = document.getElementById("options-card");
const optionsList = document.getElementById("options-list");
const llmOptionsBlock = document.getElementById("llm-options-block");
const manualOnlyHint = document.getElementById("manual-only-hint");
const eventTitle = document.getElementById("event-title");
const queryText = document.getElementById("query-text");
const fallbackText = document.getElementById("fallback-text");
const fallbackRow = document.getElementById("fallback-row");
const results = document.getElementById("results");
const refreshButton = document.getElementById("refresh-btn");
const settingsButton = document.getElementById("settings-btn");
const customQueryForm = document.getElementById("custom-query-form");
const customQueryInput = document.getElementById("custom-query-input");
const customQuerySubmit = document.getElementById("custom-query-submit");
const state = {
  page: null,
  options: [],
  selectedQuery: "",
  isLoadingOptions: false,
  isLoadingArticles: false,
  llmConfigured: true,
  manualOnly: false,
};

refreshButton.addEventListener("click", () => {
  refreshCurrentView();
});

settingsButton.addEventListener("click", async () => {
  await chrome.runtime.openOptionsPage();
});

optionsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-query]");
  if (!button || state.isLoadingArticles) {
    return;
  }

  const query = button.getAttribute("data-query");
  if (!query) {
    return;
  }

  loadNewsForQuery(query);
});

customQueryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  submitCustomQuery();
});

customQuerySubmit.addEventListener("click", (event) => {
  event.preventDefault();
  submitCustomQuery();
});

loadQueryOptions();

async function refreshCurrentView() {
  const selectedQuery = state.selectedQuery;
  await loadQueryOptions({ forceRefresh: true, preserveSelectedQuery: selectedQuery });
  if (selectedQuery) {
    await loadNewsForQuery(selectedQuery, { forceRefresh: true });
  }
}

async function loadQueryOptions(options = {}) {
  const forceRefresh = Boolean(options?.forceRefresh);
  const preserveSelectedQuery = options?.preserveSelectedQuery || "";
  state.isLoadingOptions = true;
  state.isLoadingArticles = false;
  state.selectedQuery = preserveSelectedQuery;
  renderStatus("Loading options", "Reading the current Polymarket page and preparing search options…");
  metaCard.classList.add("hidden");
  optionsCard.classList.add("hidden");
  results.innerHTML = "";
  optionsList.innerHTML = "";

  try {
    const response = await chrome.runtime.sendMessage({
      type: "PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS",
      forceRefresh,
    });
    if (!response?.ok) {
      throw new Error(response?.error || "Failed to load search options.");
    }

    renderQueryOptionsState(response.data);
  } catch (error) {
    renderStatus("Could not load options", error?.message || String(error));
  } finally {
    state.isLoadingOptions = false;
  }
}

async function loadNewsForQuery(query, options = {}) {
  const forceRefresh = Boolean(options?.forceRefresh);
  state.selectedQuery = query;
  state.isLoadingArticles = true;
  customQuerySubmit.disabled = true;
  renderMeta();
  renderQueryOptions();
  renderStatus("Loading news", `Searching OpenNews for ${query}…`);
  results.innerHTML = "";

  try {
    const response = await chrome.runtime.sendMessage({
      type: "PM_FETCH_NEWS_FOR_QUERY",
      query,
      forceRefresh,
    });
    if (!response?.ok) {
      throw new Error(response?.error || "Failed to load related news.");
    }

    renderArticles(response.data);
  } catch (error) {
    renderStatus("Could not load news", error?.message || String(error));
  } finally {
    state.isLoadingArticles = false;
    customQuerySubmit.disabled = false;
    renderQueryOptions();
  }
}

function submitCustomQuery() {
  if (state.isLoadingArticles) {
    return;
  }

  const query = customQueryInput.value.trim();
  if (!query) {
    renderStatus("Enter a query", "Type a custom search query or choose one of the suggested options.");
    return;
  }

  loadNewsForQuery(query);
}

function renderQueryOptionsState(data) {
  state.page = data?.page || null;
  state.options = Array.isArray(data?.options) ? data.options : [];
  state.selectedQuery = "";
  state.llmConfigured = data?.llmConfigured !== false;
  state.manualOnly = Boolean(data?.manualOnly);

  fallbackText.textContent = data?.fallbackUsed
    ? data?.llmError
      ? `Yes · ${data.llmError}`
      : "Yes"
    : "No";
  renderMeta();
  renderQueryOptions();
  metaCard.classList.remove("hidden");
  optionsCard.classList.remove("hidden");

  if (state.manualOnly) {
    statusCard.classList.add("hidden");
    return;
  }

  if (!state.options.length) {
    renderStatus("No search options found", "The LLM did not return any usable search options.");
    return;
  }

  renderStatus(
    "Choose a query",
    `Generated ${state.options.length} search option${state.options.length === 1 ? "" : "s"}.`
  );
}

function renderArticles(data) {
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  queryText.textContent = data?.query || state.selectedQuery || "Choose a search option below.";

  if (!articles.length) {
    renderStatus("No related news found", "OpenNews returned no matching articles for this query.");
    return;
  }

  renderStatus("Loaded", `${articles.length} related article${articles.length === 1 ? "" : "s"} found.`);
  results.innerHTML = articles.map(renderArticleCard).join("");
}

function renderMeta() {
  eventTitle.textContent = state.page?.title || "Polymarket event";
  queryText.textContent = state.selectedQuery || "Choose a search option below.";
  fallbackRow.classList.toggle("hidden", !state.llmConfigured);
}

function renderQueryOptions() {
  manualOnlyHint.classList.toggle("hidden", !state.manualOnly);
  llmOptionsBlock.classList.toggle("hidden", !state.llmConfigured);
  optionsList.innerHTML = state.options.map((option) => renderQueryOption(option)).join("");
}

function renderQueryOption(option) {
  const isActive = state.selectedQuery === option.query;
  const activeClass = isActive ? " active" : "";
  const disabledAttr = state.isLoadingArticles ? " disabled" : "";

  return `
    <button type="button" class="option-button${activeClass}" data-query="${escapeAttribute(option.query)}"${disabledAttr}>
      <span class="option-query">${escapeHtml(option.query)}</span>
      <span class="option-focus">${escapeHtml(option.focus || "Search related news for this market.")}</span>
    </button>
  `;
}

function renderArticleCard(article) {
  return `
    <article class="result-card">
      <a class="result-title" href="${escapeAttribute(article.url)}" target="_blank" rel="noopener noreferrer">
        ${escapeHtml(article.title)}
      </a>
      <div class="result-meta">${escapeHtml(joinMeta(article.source, article.publishedAt))}</div>
      <div class="result-summary">${escapeHtml(article.summary || "No summary available.")}</div>
    </article>
  `;
}

function renderStatus(title, text) {
  statusCard.classList.remove("hidden");
  statusTitle.textContent = title;
  statusText.textContent = text;
}

function joinMeta(source, publishedAt) {
  return [source, publishedAt].filter(Boolean).join(" · ");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
