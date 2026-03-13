const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadBackgroundModule(overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8");
  const context = {
    console,
    fetch: overrides.fetch || (async () => {
      throw new Error("fetch should not run in unit tests");
    }),
    chrome: {
      runtime: {
        onMessage: {
          addListener() {},
        },
        openOptionsPage: async () => {},
      },
      storage: {
        local: {
          get: overrides.storageGet || (async () => ({})),
          set: overrides.storageSet || (async () => {}),
        },
      },
      tabs: {
        query: overrides.queryTabs || (async () => []),
        sendMessage: overrides.sendMessage || (async () => {
          throw new Error("sendMessage should be stubbed in this test");
        }),
      },
    },
    URL,
    URLSearchParams,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Date: overrides.Date || Date,
    Math,
    Set,
  };

  vm.createContext(context);
  vm.runInContext(source, context);
  return context;
}

test("fetchNewsForActiveTab returns a settings error when token is missing", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({ opennewsToken: "" }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
  });

  await assert.rejects(
    () => context.fetchNewsForActiveTab(),
    /OpenNews token is not configured/i
  );
});

test("fetchNewsForActiveTab returns an LLM settings error when config is missing", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "",
      llmApiKey: "",
      llmModel: "",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
  });

  await assert.rejects(
    () => context.fetchNewsForActiveTab(),
    /LLM settings are incomplete/i
  );
});

test("fetchQueryOptionsForActiveTab falls back to manual-only mode when LLM settings are missing", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "",
      llmApiKey: "",
      llmModel: "",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
  });

  const result = await context.fetchQueryOptionsForActiveTab();
  assert.equal(result.page.title, "Will BTC hit 100k?");
  assert.equal(result.manualOnly, true);
  assert.equal(result.llmConfigured, false);
  assert.deepEqual(result.options, []);
});

test("fetchNewsForActiveTab rejects non-event pages", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/markets" }],
    sendMessage: async () => ({
      isPolymarketEvent: false,
      slug: null,
      title: "Markets",
      pageText: "",
    }),
  });

  await assert.rejects(
    () => context.fetchNewsForActiveTab(),
    /not a polymarket event page/i
  );
});

test("fetchNewsForActiveTab uses LLM rewrite query and returns normalized OpenNews articles", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });

      if (String(url).includes("/chat/completions")) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    query: "bitcoin ETF inflows price catalysts",
                    focus: "Searching for BTC price-moving ETF news tied to this market.",
                  }),
                },
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        json: async () => ({
          count: 2,
          result: [
            {
              title: "BTC rises on ETF optimism",
              url: "https://example.com/a",
              source_name: "Example",
              publish_time: "2026-03-12T10:00:00Z",
              abstract: "Short summary",
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForActiveTab();
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));
  assert.ok(openNewsCall, "expected an OpenNews request");

  assert.equal(result.page.title, "Will BTC hit 100k?");
  assert.equal(result.query, "bitcoin ETF inflows price catalysts");
  assert.equal(result.rewrite.query, "bitcoin ETF inflows price catalysts");
  assert.equal(result.rewrite.focus, "Searching for BTC price-moving ETF news tied to this market.");
  assert.equal(result.fallbackUsed, false);
  assert.match(JSON.parse(openNewsCall.options.body).q, /bitcoin ETF inflows price catalysts/);
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].title, "BTC rises on ETF optimism");
  assert.equal(result.articles[0].source, "Example");
  assert.equal(result.articles[0].url, "https://example.com/a");
});

test("fetchNewsForActiveTab falls back to the basic query when the LLM returns invalid JSON", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });

      if (String(url).includes("/chat/completions")) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: "not valid json",
                },
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        json: async () => ({
          result: [
            {
              title: "Fallback result",
              url: "https://example.com/fallback",
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForActiveTab();
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));
  const requestBody = JSON.parse(openNewsCall.options.body);

  assert.equal(result.fallbackUsed, true);
  assert.equal(result.query, "BTC");
  assert.equal(result.rewrite.query, "BTC");
  assert.match(result.rewrite.focus, /BTC/);
  assert.deepEqual(requestBody.coins, ["BTC"]);
});

test("buildFallbackQueryRewrite uses only the quoted subject when the title contains one", () => {
  const context = loadBackgroundModule();
  const rewrite = context.buildFallbackQueryRewrite({
    title: 'Will "The Epstein Files" reach #1 on Apple Podcast by March 15?',
    slug: "the-epstein-files-apple-podcast",
  });

  assert.equal(rewrite.query, '"The Epstein Files"');
  assert.equal(rewrite.focus, "Searching news directly about The Epstein Files.");
});

test("buildFallbackQueryRewrite extracts the noun subject from market-condition titles", () => {
  const context = loadBackgroundModule();
  const rewrite = context.buildFallbackQueryRewrite({
    title: "Bitcoin Up or Down - 5 Minutes",
    slug: "bitcoin-up-or-down-5-minutes",
  });

  assert.equal(rewrite.query, "Bitcoin");
  assert.match(rewrite.focus, /Bitcoin/);
});

test("buildFallbackQueryOptions stays centered on the noun subject for market-condition titles", () => {
  const context = loadBackgroundModule();
  const options = context.buildFallbackQueryOptions({
    title: "Bitcoin Up or Down - 5 Minutes",
    slug: "bitcoin-up-or-down-5-minutes",
  });

  assert.equal(options[0].query, "Bitcoin");
  assert.equal(options[1].query, "Bitcoin latest news");
  assert.equal(options[2].query, "Bitcoin market news");
});

test("buildQueryRewritePrompt tells the LLM to use only the quoted subject when present", () => {
  const context = loadBackgroundModule();
  const prompt = context.buildQueryRewritePrompt({
    title: 'Will "The Epstein Files" reach #1 on Apple Podcast by March 15?',
    slug: "the-epstein-files-apple-podcast",
    pageText: "Podcast market details",
  });

  assert.match(prompt, /quoted subject/i);
  assert.match(prompt, /use only that subject/i);
});

test("fetchNewsForActiveTab keeps only the quoted subject even if the LLM returns a broader query", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/epstein-files" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/epstein-files",
      slug: "epstein-files",
      title: 'Will "The Epstein Files" reach #1 on Apple Podcast by March 15?',
      pageText: "Podcast market details",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });

      if (String(url).includes("/chat/completions")) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    query: '"The Epstein Files" Apple Podcasts ranking #1',
                    focus: "Searching recent news about The Epstein Files.",
                  }),
                },
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        json: async () => ({
          result: [
            {
              title: "The Epstein Files keeps gaining attention",
              url: "https://example.com/epstein-files",
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForActiveTab();
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));
  const requestBody = JSON.parse(openNewsCall.options.body);

  assert.equal(result.query, '"The Epstein Files"');
  assert.equal(result.rewrite.query, '"The Epstein Files"');
  assert.equal(requestBody.q, '"The Epstein Files"');
  assert.equal(result.rewrite.focus, "Searching recent news about The Epstein Files.");
});

test("fetchQueryOptionsForActiveTab returns LLM-generated query options for the active page", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async (url) => {
      if (!String(url).includes("/chat/completions")) {
        throw new Error("OpenNews should not be called when only fetching query options");
      }

      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  options: [
                    {
                      query: "bitcoin latest news",
                      focus: "Broad recent BTC coverage.",
                    },
                    {
                      query: "bitcoin ETF news",
                      focus: "ETF-driven BTC developments.",
                    },
                    {
                      query: "bitcoin macro catalysts",
                      focus: "Macro stories that move BTC.",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchQueryOptionsForActiveTab();

  assert.equal(result.page.title, "Will BTC hit 100k?");
  assert.equal(result.fallbackUsed, false);
  assert.equal(result.options.length, 3);
  assert.equal(result.options[0].query, "bitcoin latest news");
  assert.equal(result.options[1].query, "bitcoin ETF news");
  assert.equal(result.options[2].query, "bitcoin macro catalysts");
});

test("fetchQueryOptionsForActiveTab keeps the exact quoted subject first and drops ranking-oriented variants", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/epstein-files" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/epstein-files",
      slug: "epstein-files",
      title: 'Will "The Epstein Files" reach #1 on Apple Podcast by March 15?',
      pageText: "Podcast market details",
    }),
    fetch: async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                options: [
                  {
                    query: '"The Epstein Files" Apple Podcasts ranking',
                    focus: "Ranking-oriented coverage.",
                  },
                  {
                    query: '"The Epstein Files" latest news',
                    focus: "Recent reporting about the show.",
                  },
                  {
                    query: '"The Epstein Files" podcast',
                    focus: "Podcast-focused coverage.",
                  },
                ],
              }),
            },
          },
        ],
      }),
    }),
  });

  const result = await context.fetchQueryOptionsForActiveTab();

  assert.equal(result.options[0].query, '"The Epstein Files"');
  assert.equal(result.options[1].query, '"The Epstein Files" latest news');
  assert.equal(result.options[2].query, '"The Epstein Files" podcast');
});

test("fetchNewsForQuery returns normalized OpenNews articles for the selected query", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          result: [
            {
              title: "Selected query result",
              url: "https://example.com/selected",
              source_name: "Example",
              publish_time: "2026-03-12T12:00:00Z",
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForQuery('"The Epstein Files"');
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));

  assert.ok(openNewsCall, "expected OpenNews request for selected query");
  assert.equal(result.query, '"The Epstein Files"');
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].title, "Selected query result");
  assert.equal(JSON.parse(openNewsCall.options.body).q, '"The Epstein Files"');
});

test("fetchNewsForQuery maps the documented OpenNews data payload shape", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              text: "BTC rallies after ETF flow update",
              link: "https://example.com/btc-rally",
              newsType: "Bloomberg",
              ts: 1708473600000,
              aiRating: {
                enSummary: "ETF-related BTC summary",
              },
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForQuery("BTC");
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));

  assert.ok(openNewsCall, "expected OpenNews request for selected query");
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].title, "BTC rallies after ETF flow update");
  assert.equal(result.articles[0].url, "https://example.com/btc-rally");
  assert.equal(result.articles[0].source, "Bloomberg");
  assert.equal(result.articles[0].summary, "ETF-related BTC summary");
  assert.equal(result.articles[0].publishedAt, "1708473600000");
});

test("fetchNewsForQuery uses coin filters for pure ticker queries", async () => {
  const fetchCalls = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
    }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          data: [],
        }),
      };
    },
  });

  await context.fetchNewsForQuery("BTC");
  const openNewsCall = fetchCalls.find((call) => String(call.url).includes("/open/news_search"));
  const requestBody = JSON.parse(openNewsCall.options.body);

  assert.deepEqual(requestBody.coins, ["BTC"]);
  assert.equal("q" in requestBody, false);
});

test("fetchNewsForQuery syncs fetched articles to the active tab for chart markers", async () => {
  const sentMessages = [];
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
    }),
    queryTabs: async () => [{ id: 99, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async (tabId, message) => {
      sentMessages.push({ tabId, message });
      return { ok: true };
    },
    fetch: async () => ({
      ok: true,
      json: async () => ({
        data: [
          {
            text: "BTC rallies after ETF flow update",
            link: "https://example.com/btc-rally",
            ts: 1708473600000,
          },
        ],
      }),
    }),
  });

  const result = await context.fetchNewsForQuery("BTC");

  assert.equal(result.articles.length, 1);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].tabId, 99);
  assert.equal(sentMessages[0].message.type, "PM_RENDER_NEWS_MARKERS");
  assert.equal(sentMessages[0].message.query, "BTC");
  assert.equal(sentMessages[0].message.articles.length, 1);
});

test("fetchQueryOptionsForActiveTab returns cached options within 4 hours without calling the LLM", async () => {
  const now = Date.parse("2026-03-13T12:00:00Z");
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }

  const context = loadBackgroundModule({
    Date: FakeDate,
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
      "query-options::btc-hit-100k": {
        savedAt: now - (60 * 60 * 1000),
        expiresAt: now + (3 * 60 * 60 * 1000),
        data: {
          page: { title: "Will BTC hit 100k?" },
          options: [
            { query: "bitcoin latest news", focus: "Recent BTC coverage." },
          ],
          fallbackUsed: false,
          llmError: null,
        },
      },
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/btc-hit-100k" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/btc-hit-100k",
      slug: "btc-hit-100k",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async () => {
      throw new Error("LLM should not be called when query options cache is still valid");
    },
  });

  const result = await context.fetchQueryOptionsForActiveTab();

  assert.equal(result.options.length, 1);
  assert.equal(result.options[0].query, "bitcoin latest news");
});

test("fetchQueryOptionsForActiveTab bypasses cache when forceRefresh is true", async () => {
  const now = Date.parse("2026-03-13T12:00:00Z");
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }

  const storageSetCalls = [];
  const fetchCalls = [];
  const context = loadBackgroundModule({
    Date: FakeDate,
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
      "query-options::btc-hit-100k": {
        savedAt: now - (60 * 60 * 1000),
        expiresAt: now + (3 * 60 * 60 * 1000),
        data: {
          page: { title: "Will BTC hit 100k?" },
          options: [
            { query: "stale cached query", focus: "Old result." },
          ],
          fallbackUsed: false,
          llmError: null,
        },
      },
    }),
    storageSet: async (payload) => {
      storageSetCalls.push(payload);
    },
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/btc-hit-100k" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/btc-hit-100k",
      slug: "btc-hit-100k",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async (url) => {
      fetchCalls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  options: [
                    { query: "bitcoin latest news", focus: "Fresh result." },
                  ],
                }),
              },
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchQueryOptionsForActiveTab(true);

  assert.equal(result.options[0].query, "bitcoin latest news");
  assert.equal(fetchCalls.length, 1);
  assert.equal(storageSetCalls.length, 1);
});

test("fetchNewsForQuery returns cached news within 4 hours without calling OpenNews", async () => {
  const now = Date.parse("2026-03-13T12:00:00Z");
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }

  const context = loadBackgroundModule({
    Date: FakeDate,
    storageGet: async () => ({
      opennewsToken: "token-123",
      'news-results::"the-epstein-files"': {
        savedAt: now - (30 * 60 * 1000),
        expiresAt: now + (3.5 * 60 * 60 * 1000),
        data: {
          query: '"The Epstein Files"',
          articles: [
            {
              title: "Cached result",
              url: "https://example.com/cached",
              publishedAt: "2026-03-13T10:00:00Z",
            },
          ],
        },
      },
    }),
    fetch: async () => {
      throw new Error("OpenNews should not be called when news cache is still valid");
    },
    queryTabs: async () => [{ id: 99, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({ ok: true }),
  });

  const result = await context.fetchNewsForQuery('"The Epstein Files"');

  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].title, "Cached result");
});

test("fetchNewsForQuery bypasses cached news when forceRefresh is true", async () => {
  const now = Date.parse("2026-03-13T12:00:00Z");
  class FakeDate extends Date {
    static now() {
      return now;
    }
  }

  const fetchCalls = [];
  const storageSetCalls = [];
  const context = loadBackgroundModule({
    Date: FakeDate,
    storageGet: async () => ({
      opennewsToken: "token-123",
      "news-results::btc": {
        savedAt: now - (30 * 60 * 1000),
        expiresAt: now + (3.5 * 60 * 60 * 1000),
        data: {
          query: "BTC",
          articles: [
            {
              title: "Cached BTC result",
              url: "https://example.com/cached-btc",
            },
          ],
        },
      },
    }),
    storageSet: async (payload) => {
      storageSetCalls.push(payload);
    },
    queryTabs: async () => [{ id: 99, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({ ok: true }),
    fetch: async (url, options = {}) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              text: "Fresh BTC result",
              link: "https://example.com/fresh-btc",
              ts: 1708473600000,
              aiRating: {
                score: 87,
                enSummary: "Fresh summary",
              },
            },
          ],
        }),
      };
    },
  });

  const result = await context.fetchNewsForQuery("BTC", true);

  assert.equal(result.articles[0].title, "Fresh BTC result");
  assert.equal(fetchCalls.length, 1);
  assert.equal(storageSetCalls.length, 1);
  assert.equal(result.articles[0].aiScore, 87);
});

test("fetchNewsForActiveTab surfaces OpenNews request failures", async () => {
  const context = loadBackgroundModule({
    storageGet: async () => ({
      opennewsToken: "token-123",
      llmBaseUrl: "https://llm.example.com/v1",
      llmApiKey: "llm-key",
      llmModel: "gpt-compatible",
    }),
    queryTabs: async () => [{ id: 1, url: "https://polymarket.com/event/test-market" }],
    sendMessage: async () => ({
      isPolymarketEvent: true,
      url: "https://polymarket.com/event/test-market",
      slug: "test-market",
      title: "Will BTC hit 100k?",
      pageText: "bitcoin market details",
    }),
    fetch: async (url) => {
      if (String(url).includes("/chat/completions")) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    query: "bitcoin ETF inflows",
                    focus: "Searching for recent BTC ETF-related catalysts.",
                  }),
                },
              },
            ],
          }),
        };
      }

      return {
        ok: false,
        status: 401,
        text: async () => "Unauthorized",
      };
    },
  });

  await assert.rejects(
    () => context.fetchNewsForActiveTab(),
    /OpenNews request failed/i
  );
});
