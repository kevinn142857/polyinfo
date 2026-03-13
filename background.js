const OPENNEWS_URL = "https://ai.6551.io/open/news_search";
const STORAGE_DEFAULTS = {
  opennewsToken: "",
  llmBaseUrl: "",
  llmApiKey: "",
  llmModel: "",
};
const DEFAULT_NEWS_LIMIT = 10;
const CACHE_TTL_MS = 4 * 60 * 60 * 1000;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));

  return true;
});

async function handleMessage(message) {
  switch (message?.type) {
    case "PM_FETCH_ACTIVE_PAGE_NEWS":
      return fetchNewsForActiveTab(Boolean(message?.forceRefresh));
    case "PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS":
      return fetchQueryOptionsForActiveTab(Boolean(message?.forceRefresh));
    case "PM_FETCH_NEWS_FOR_QUERY":
      return fetchNewsForQuery(message?.query, Boolean(message?.forceRefresh));
    case "PM_TEST_OPENNEWS":
      return testOpenNewsConnection();
    default:
      throw new Error(`Unknown message type: ${String(message?.type || "<empty>")}`);
  }
}

async function fetchQueryOptionsForActiveTab(forceRefresh = false) {
  const settings = await getSettings();
  if (!settings.opennewsToken) {
    throw new Error("OpenNews token is not configured. Open settings and add your token.");
  }

  const activeTab = await getActiveTab();
  const page = await getActivePageContext(activeTab.id);
  if (!page?.isPolymarketEvent) {
    throw new Error("The active tab is not a Polymarket event page.");
  }

  if (!hasLlmSettings(settings)) {
    return {
      page,
      options: [],
      fallbackUsed: false,
      llmError: null,
      llmConfigured: false,
      manualOnly: true,
    };
  }

  const cacheKey = buildQueryOptionsCacheKey(page);
  if (!forceRefresh) {
    const cached = await readCache(cacheKey);
    if (cached) {
      return cached;
    }
  }

  assertLlmSettings(settings);
  const fallbackOptions = buildFallbackQueryOptions(page);
  const optionsResult = await buildQueryOptionsWithLlm(page, settings).catch((error) => ({
    options: fallbackOptions,
    fallbackUsed: true,
    llmError: error?.message || String(error),
  }));

  const result = {
    page,
    options: optionsResult.options,
    fallbackUsed: optionsResult.fallbackUsed,
    llmError: optionsResult.llmError || null,
    llmConfigured: true,
    manualOnly: false,
  };
  await writeCache(cacheKey, result);
  return result;
}

async function fetchNewsForQuery(query, forceRefresh = false) {
  const settings = await getSettings();
  if (!settings.opennewsToken) {
    throw new Error("OpenNews token is not configured. Open settings and add your token.");
  }

  const normalizedQuery = normalizeWhitespace(query);
  if (!normalizedQuery) {
    throw new Error("No query was selected.");
  }

  const cacheKey = buildNewsResultsCacheKey(normalizedQuery);
  if (!forceRefresh) {
    const cached = await readCache(cacheKey);
    if (cached) {
      await syncNewsMarkersToActiveTab(normalizedQuery, cached.articles);
      return cached;
    }
  }

  const articles = await fetchOpenNews({
    token: settings.opennewsToken,
    query: normalizedQuery,
    limit: DEFAULT_NEWS_LIMIT,
  });
  await syncNewsMarkersToActiveTab(normalizedQuery, articles);

  const result = {
    query: normalizedQuery,
    articles,
  };
  await writeCache(cacheKey, result);
  return result;
}

async function fetchNewsForActiveTab(forceRefresh = false) {
  const settings = await getSettings();
  if (!settings.opennewsToken) {
    throw new Error("OpenNews token is not configured. Open settings and add your token.");
  }

  const activeTab = await getActiveTab();
  const page = await getActivePageContext(activeTab.id);
  if (!page?.isPolymarketEvent) {
    throw new Error("The active tab is not a Polymarket event page.");
  }

  assertLlmSettings(settings);
  const fallbackRewrite = buildFallbackQueryRewrite(page);
  const rewriteResult = await buildQueryRewriteWithLlm(page, settings).catch((error) => ({
    rewrite: fallbackRewrite,
    fallbackUsed: true,
    llmError: error?.message || String(error),
  }));
  const query = rewriteResult.rewrite.query;
  const newsResult = await fetchNewsForQuery(query, forceRefresh);
  const articles = newsResult.articles;
  await syncNewsMarkersToActiveTab(query, articles);

  return {
    page,
    query,
    rewrite: rewriteResult.rewrite,
    fallbackUsed: rewriteResult.fallbackUsed,
    llmError: rewriteResult.llmError || null,
    articles,
  };
}

function buildQueryOptionsCacheKey(page) {
  return `query-options::${normalizeCacheToken(page?.slug || page?.title || "unknown")}`;
}

function buildNewsResultsCacheKey(query) {
  return `news-results::${normalizeCacheToken(query)}`;
}

function normalizeCacheToken(value) {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/\s+/g, "-");
}

async function readCache(key) {
  const payload = await chrome.storage.local.get(key);
  const record = payload?.[key];
  if (!record || typeof record !== "object") {
    return null;
  }

  if (!Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) {
    return null;
  }

  return record.data ?? null;
}

async function writeCache(key, data) {
  const now = Date.now();
  await chrome.storage.local.set({
    [key]: {
      savedAt: now,
      expiresAt: now + CACHE_TTL_MS,
      data,
    },
  });
}

async function testOpenNewsConnection() {
  const settings = await getSettings();
  if (!settings.opennewsToken) {
    throw new Error("OpenNews token is not configured.");
  }

  const articles = await fetchOpenNews({
    token: settings.opennewsToken,
    query: "bitcoin BTC",
    limit: 3,
  });

  return {
    status: "success",
    articleCount: articles.length,
    sampleTitles: articles.map((article) => article.title).filter(Boolean),
  };
}

async function syncNewsMarkersToActiveTab(query, articles) {
  try {
    const activeTab = await getActiveTab();
    await chrome.tabs.sendMessage(activeTab.id, {
      type: "PM_RENDER_NEWS_MARKERS",
      query,
      articles,
    });
  } catch (_error) {
    // Marker sync is best-effort. Popup results should still work if the page cannot render them.
  }
}

async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_DEFAULTS);
  return {
    ...STORAGE_DEFAULTS,
    ...stored,
  };
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = Array.isArray(tabs) ? tabs[0] : null;
  if (!tab?.id) {
    throw new Error("Could not determine the active browser tab.");
  }
  return tab;
}

async function getActivePageContext(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: "PM_GET_PAGE_CONTEXT" });
    if (response?.ok === true) {
      return response.data;
    }
    if (response && typeof response === "object" && !("ok" in response)) {
      return response;
    }
    if (!response?.ok) {
      throw new Error(response?.error || "Failed to read page context.");
    }
  } catch (_error) {
    throw new Error("Could not read the active page. Make sure the tab is a loaded Polymarket event page.");
  }
}

function buildOpenNewsQuery(page) {
  const extractedSubject = extractNewsSubject(page?.title) || extractNewsSubject(slugToWords(page?.slug));
  const parts = [extractedSubject, page?.title, slugToWords(page?.slug)];
  const seen = new Set();

  return parts
    .map((part) => normalizeWhitespace(part))
    .filter(Boolean)
    .filter((part) => {
      const key = part.toLowerCase();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .join(" ");
}

function buildFallbackQueryRewrite(page) {
  const quotedSubject = extractQuotedSubject(page?.title);
  if (quotedSubject) {
    return {
      query: formatSubjectQuery(quotedSubject),
      focus: `Searching news directly about ${quotedSubject}.`,
    };
  }

  const subject = extractNewsSubject(page?.title) || extractNewsSubject(slugToWords(page?.slug));
  if (subject) {
    return {
      query: subject,
      focus: `Searching news directly about ${subject}.`,
    };
  }

  return {
    query: buildOpenNewsQuery(page),
    focus: "Searching general news related to the market title and event slug.",
  };
}

function buildFallbackQueryOptions(page) {
  const quotedSubject = extractQuotedSubject(page?.title);
  if (quotedSubject) {
    const subjectQuery = formatSubjectQuery(quotedSubject);
    return dedupeQueryOptions([
      {
        query: subjectQuery,
        focus: `Searching news directly about ${quotedSubject}.`,
      },
      {
        query: `${subjectQuery} latest news`,
        focus: `Searching recent reporting about ${quotedSubject}.`,
      },
      {
        query: `${subjectQuery} podcast`,
        focus: `Searching podcast-focused coverage about ${quotedSubject}.`,
      },
    ]).slice(0, 3);
  }

  const subject = extractNewsSubject(page?.title) || extractNewsSubject(slugToWords(page?.slug));
  if (subject) {
    return dedupeQueryOptions([
      {
        query: subject,
        focus: `Searching news directly about ${subject}.`,
      },
      {
        query: `${subject} latest news`,
        focus: `Searching recent reporting about ${subject}.`,
      },
      {
        query: `${subject} market news`,
        focus: `Searching market-related coverage about ${subject}.`,
      },
    ]).slice(0, 3);
  }

  return dedupeQueryOptions([
    {
      query: normalizeWhitespace(page?.title),
      focus: "Searching the market title directly.",
    },
    {
      query: buildOpenNewsQuery(page),
      focus: "Searching the market title with event slug context.",
    },
    {
      query: normalizeWhitespace(slugToWords(page?.slug)),
      focus: "Searching the event slug keywords directly.",
    },
  ]).slice(0, 3);
}

function slugToWords(slug) {
  return String(slug || "").replace(/[-_]+/g, " ").trim();
}

function extractQuotedSubject(title) {
  const match = String(title || "").match(/["“]([^"”]+)["”]/);
  return normalizeWhitespace(match?.[1]);
}

function formatSubjectQuery(subject) {
  return `"${normalizeWhitespace(subject)}"`;
}

function extractNewsSubject(value) {
  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return "";
  }

  const withoutQuestionLead = normalized
    .replace(/^(will|would|can|could|did|does|do|is|are|was|were|has|have|had)\s+/i, "")
    .replace(/\b(yes|no)\b/gi, " ");

  const stripped = withoutQuestionLead
    .replace(/\b(up|down|higher|lower|above|below|over|under|reach|reaches|reached|hit|hits|by|before|after|within|during)\b/gi, " ")
    .replace(/\b\d+\s*(minutes?|hours?|days?|weeks?|months?|years?)\b/gi, " ")
    .replace(/\b(minutes?|hours?|days?|weeks?|months?|years?)\b/gi, " ")
    .replace(/[?]/g, " ");

  const titleCaseMatch = stripped.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b/);
  if (titleCaseMatch?.[1]) {
    return normalizeWhitespace(titleCaseMatch[1]);
  }

  const upperTokenMatch = stripped.match(/\b([A-Z0-9]{2,10})\b/);
  if (upperTokenMatch?.[1]) {
    return upperTokenMatch[1];
  }

  return "";
}

function assertLlmSettings(settings) {
  if (!hasLlmSettings(settings)) {
    throw new Error("LLM settings are incomplete. Open settings and add the base URL, API key, and model.");
  }
}

function hasLlmSettings(settings) {
  return Boolean(
    normalizeWhitespace(settings?.llmBaseUrl) &&
    normalizeWhitespace(settings?.llmApiKey) &&
    normalizeWhitespace(settings?.llmModel)
  );
}

async function buildQueryRewriteWithLlm(page, settings) {
  const response = await fetch(buildChatCompletionsUrl(settings.llmBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.llmApiKey}`,
    },
    body: JSON.stringify({
      model: settings.llmModel,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content: "You rewrite prediction market titles into concise news-search queries. Reply with JSON only.",
        },
        {
          role: "user",
          content: buildQueryRewritePrompt(page),
        },
      ],
    }),
  });

  if (!response.ok) {
    const details = await safeReadText(response);
    throw new Error(`LLM request failed (${response.status}): ${details || "Unknown error"}`);
  }

  const payload = await response.json();
  const rawContent = getChatCompletionContent(payload);
  const parsedRewrite = parseRewriteJson(rawContent);
  const normalizedRewrite = normalizeRewrite(parsedRewrite, page);

  if (!normalizedRewrite.query) {
    throw new Error("LLM returned JSON without a usable query.");
  }

  return {
    rewrite: normalizedRewrite,
    fallbackUsed: false,
    llmError: null,
  };
}

async function buildQueryOptionsWithLlm(page, settings) {
  const response = await fetch(buildChatCompletionsUrl(settings.llmBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.llmApiKey}`,
    },
    body: JSON.stringify({
      model: settings.llmModel,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: "You rewrite prediction market titles into short candidate news-search queries. Reply with JSON only.",
        },
        {
          role: "user",
          content: buildQueryOptionsPrompt(page),
        },
      ],
    }),
  });

  if (!response.ok) {
    const details = await safeReadText(response);
    throw new Error(`LLM request failed (${response.status}): ${details || "Unknown error"}`);
  }

  const payload = await response.json();
  const rawContent = getChatCompletionContent(payload);
  const parsedOptions = parseQueryOptionsJson(rawContent);
  const normalizedOptions = normalizeQueryOptions(parsedOptions, page);

  if (!normalizedOptions.length) {
    throw new Error("LLM returned JSON without usable query options.");
  }

  return {
    options: normalizedOptions,
    fallbackUsed: false,
    llmError: null,
  };
}

function buildChatCompletionsUrl(baseUrl) {
  return `${String(baseUrl || "").replace(/\/+$/, "")}/chat/completions`;
}

function buildQueryRewritePrompt(page) {
  const text = normalizeWhitespace(page?.pageText || "").slice(0, 1200);
  return [
    "Given this Polymarket event, rewrite it into a better OpenNews search query.",
    "Only return JSON with keys: query, focus.",
    "The query should search related news only. Do not classify the event, predict outcomes, or reason about resolution evidence.",
    'If the title contains a quoted subject, use only that subject in the query.',
    "Do not include ranking, platform, date, or resolution-condition terms when a quoted subject is present.",
    `Title: ${normalizeWhitespace(page?.title)}`,
    `Slug: ${normalizeWhitespace(slugToWords(page?.slug))}`,
    `Page text: ${text || "N/A"}`,
  ].join("\n");
}

function buildQueryOptionsPrompt(page) {
  const text = normalizeWhitespace(page?.pageText || "").slice(0, 1200);
  return [
    "Given this Polymarket event, generate 3 candidate OpenNews search queries.",
    "Only return JSON with key options.",
    "options must be an array of objects with keys: query, focus.",
    "Each query should search related news only.",
    "If the title contains a quoted subject, keep all options centered on that subject.",
    "If the title contains a quoted subject, the first option should be the exact quoted subject.",
    "Do not include ranking, platform, date, or resolution-condition terms when a quoted subject is present.",
    `Title: ${normalizeWhitespace(page?.title)}`,
    `Slug: ${normalizeWhitespace(slugToWords(page?.slug))}`,
    `Page text: ${text || "N/A"}`,
  ].join("\n");
}

function getChatCompletionContent(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  throw new Error("LLM response did not include message content.");
}

function parseRewriteJson(rawContent) {
  return parseJsonContent(rawContent);
}

function parseQueryOptionsJson(rawContent) {
  const parsed = parseJsonContent(rawContent);
  if (Array.isArray(parsed?.options)) {
    return parsed.options;
  }
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && typeof parsed === "object" && parsed.query) {
    return [parsed];
  }
  throw new Error("LLM response was missing query options.");
}

function parseJsonContent(rawContent) {
  const text = String(rawContent || "").trim();
  if (!text) {
    throw new Error("LLM response content was empty.");
  }

  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : text;

  try {
    return JSON.parse(candidate);
  } catch (_error) {
    throw new Error("LLM response was not valid JSON.");
  }
}

function normalizeRewrite(rewrite, page) {
  const fallback = buildFallbackQueryRewrite(page);
  const quotedSubject = extractQuotedSubject(page?.title);
  return {
    query: quotedSubject ? formatSubjectQuery(quotedSubject) : normalizeWhitespace(rewrite?.query),
    focus: normalizeWhitespace(rewrite?.focus) || fallback.focus,
  };
}

function normalizeQueryOptions(options, page) {
  const fallbackOptions = buildFallbackQueryOptions(page);
  const quotedSubject = extractQuotedSubject(page?.title);
  let normalized = Array.isArray(options)
    ? options
      .map((option) => ({
        query: normalizeWhitespace(option?.query),
        focus: normalizeWhitespace(option?.focus),
      }))
      .filter((option) => option.query)
    : [];

  if (quotedSubject) {
    const subjectKey = quotedSubject.toLowerCase();
    normalized = normalized.filter((option) => option.query.toLowerCase().includes(subjectKey));
    normalized = normalized.filter((option) => !hasQuotedSubjectBannedTerms(option.query));
    normalized = [fallbackOptions[0], ...normalized];
  }

  normalized = dedupeQueryOptions([
    ...normalized,
    ...fallbackOptions,
  ]);

  return normalized.slice(0, 3);
}

function dedupeQueryOptions(options) {
  const seen = new Set();
  return options.filter((option) => {
    const query = normalizeWhitespace(option?.query);
    if (!query) {
      return false;
    }

    const key = query.toLowerCase();
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    option.query = query;
    option.focus = normalizeWhitespace(option?.focus);
    return true;
  });
}

function hasQuotedSubjectBannedTerms(query) {
  return /\b(ranking|rank|chart|charts|apple podcasts?|spotify|billboard|top\s+\d+|#\d+|reach|reaches|reached|by\s+(?:jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))\b/i.test(query);
}

async function fetchOpenNews({ token, query, limit }) {
  const response = await fetch(OPENNEWS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(buildOpenNewsRequestBody({ query, limit })),
  });

  if (!response.ok) {
    const details = await safeReadText(response);
    throw new Error(`OpenNews request failed (${response.status}): ${details || "Unknown error"}`);
  }

  const payload = await response.json();
  const rawItems = Array.isArray(payload?.result)
    ? payload.result
    : Array.isArray(payload?.items)
      ? payload.items
      : Array.isArray(payload?.data)
        ? payload.data
        : [];

  return rawItems.map(normalizeOpenNewsItem).filter((item) => item.title && item.url);
}

function buildOpenNewsRequestBody({ query, limit }) {
  const coinFilters = extractCoinFilters(query);
  const body = {
    page: 1,
    limit,
  };

  if (coinFilters.length) {
    body.coins = coinFilters;
    return body;
  }

  body.q = query;
  return body;
}

function extractCoinFilters(query) {
  const normalized = normalizeWhitespace(query);
  if (!normalized) {
    return [];
  }

  const parts = normalized
    .split(/[,\s/]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (!parts.length) {
    return [];
  }

  const isTickerOnly = parts.every((part) => /^[A-Z0-9]{2,10}$/.test(part));
  if (!isTickerOnly) {
    return [];
  }

  return Array.from(new Set(parts));
}

function normalizeOpenNewsItem(item) {
  return {
    title: normalizeWhitespace(item?.title || item?.headline || item?.text),
    url: String(item?.url || item?.link || ""),
    source: normalizeWhitespace(item?.source_name || item?.source || item?.publisher || item?.newsType),
    publishedAt: normalizePublishedAt(item?.publish_time || item?.published_at || item?.date || item?.ts),
    aiScore: normalizeAiScore(item?.aiRating),
    summary: normalizeWhitespace(
      item?.abstract ||
      item?.summary ||
      item?.description ||
      item?.aiRating?.enSummary ||
      item?.aiRating?.summary
    ),
  };
}

function normalizeAiScore(aiRating) {
  const value = aiRating?.score ?? aiRating?.rating ?? aiRating?.value ?? aiRating?.aiScore;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return null;
  }
  return Math.round(number);
}

function normalizePublishedAt(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  return normalizeWhitespace(String(value));
}

async function safeReadText(response) {
  try {
    return await response.text();
  } catch (_error) {
    return "";
  }
}

function normalizeWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}
