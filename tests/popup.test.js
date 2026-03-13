const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function createClassList() {
  const classes = new Set();
  return {
    add(name) {
      classes.add(name);
    },
    remove(name) {
      classes.delete(name);
    },
    contains(name) {
      return classes.has(name);
    },
    toggle(name, force) {
      if (force === true) {
        classes.add(name);
        return true;
      }
      if (force === false) {
        classes.delete(name);
        return false;
      }
      if (classes.has(name)) {
        classes.delete(name);
        return false;
      }
      classes.add(name);
      return true;
    },
  };
}

function createElement(id) {
  const listeners = new Map();
  let innerHTML = "";
  let textContent = "";

  return {
    id,
    value: "",
    disabled: false,
    classList: createClassList(),
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    dispatchEvent(type, event = {}) {
      const handler = listeners.get(type);
      if (!handler) {
        return;
      }
      handler({
        preventDefault() {},
        target: this,
        currentTarget: this,
        ...event,
      });
    },
    closest() {
      return null;
    },
    set innerHTML(value) {
      innerHTML = String(value);
    },
    get innerHTML() {
      return innerHTML;
    },
    set textContent(value) {
      textContent = String(value);
    },
    get textContent() {
      return textContent;
    },
  };
}

function createPopupEnvironment({ sendMessageImpl } = {}) {
  const elementIds = [
    "status-card",
    "status-title",
    "status-text",
    "meta-card",
    "options-card",
    "options-list",
    "llm-options-block",
    "manual-only-hint",
    "event-title",
    "query-text",
    "fallback-text",
    "fallback-row",
    "results",
    "refresh-btn",
    "settings-btn",
    "custom-query-form",
    "custom-query-input",
    "custom-query-submit",
  ];

  const elements = new Map(elementIds.map((id) => [id, createElement(id)]));
  const sendMessageCalls = [];

  const document = {
    getElementById(id) {
      const element = elements.get(id);
      if (!element) {
        throw new Error(`Unknown element requested in test: ${id}`);
      }
      return element;
    },
  };

  const chrome = {
    runtime: {
      sendMessage: async (message) => {
        sendMessageCalls.push(message);
        if (sendMessageImpl) {
          return sendMessageImpl(message);
        }
        if (message?.type === "PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS") {
          return {
            ok: true,
            data: {
              page: { title: "Will BTC hit 100k?" },
              options: [
                { query: "bitcoin latest news", focus: "Recent BTC coverage." },
                { query: "bitcoin ETF news", focus: "ETF-related coverage." },
              ],
              fallbackUsed: false,
            },
          };
        }
        if (message?.type === "PM_FETCH_NEWS_FOR_QUERY") {
          return {
            ok: true,
            data: {
              query: message.query,
              articles: [
                {
                  title: "Example result",
                  url: "https://example.com/result",
                },
              ],
            },
          };
        }
        throw new Error(`Unexpected message type: ${message?.type}`);
      },
      openOptionsPage: async () => {},
    },
  };

  return { document, chrome, elements, sendMessageCalls };
}

async function loadPopupModule(overrides = {}) {
  const popupPath = path.join(__dirname, "..", "popup.js");
  const source = `${fs.readFileSync(popupPath, "utf8")}\n;globalThis.__pmxExports = { loadQueryOptions, loadNewsForQuery, state };`;
  const env = createPopupEnvironment(overrides);
  const context = {
    console,
    document: env.document,
    chrome: env.chrome,
    setTimeout,
    clearTimeout,
    Promise,
  };
  context.globalThis = context;

  vm.createContext(context);
  vm.runInContext(source, context);
  await flushAsync();

  return { ...env, exports: context.__pmxExports };
}

async function flushAsync() {
  await Promise.resolve();
  await Promise.resolve();
}

test("manual query search submits the exact typed query", async () => {
  const { elements, sendMessageCalls } = await loadPopupModule();
  const input = elements.get("custom-query-input");
  const form = elements.get("custom-query-form");

  input.value = "bitcoin whales";
  form.dispatchEvent("submit");
  await flushAsync();

  const lastMessage = sendMessageCalls.slice(-1)[0];
  assert.equal(lastMessage.type, "PM_FETCH_NEWS_FOR_QUERY");
  assert.equal(lastMessage.query, "bitcoin whales");
});

test("manual query search button submits the exact typed query", async () => {
  const { elements, sendMessageCalls } = await loadPopupModule();
  const input = elements.get("custom-query-input");
  const submitButton = elements.get("custom-query-submit");

  input.value = "btc funding rates";
  submitButton.dispatchEvent("click");
  await flushAsync();

  const lastMessage = sendMessageCalls.slice(-1)[0];
  assert.equal(lastMessage.type, "PM_FETCH_NEWS_FOR_QUERY");
  assert.equal(lastMessage.query, "btc funding rates");
});

test("refresh keeps the custom query input value", async () => {
  const { elements } = await loadPopupModule();
  const input = elements.get("custom-query-input");
  const refreshButton = elements.get("refresh-btn");

  input.value = "manual query";
  refreshButton.dispatchEvent("click");
  await flushAsync();

  assert.equal(input.value, "manual query");
});

test("refresh requests fresh query options instead of reusing cache", async () => {
  const { elements, sendMessageCalls } = await loadPopupModule();
  const refreshButton = elements.get("refresh-btn");

  refreshButton.dispatchEvent("click");
  await flushAsync();

  const refreshMessage = sendMessageCalls.findLast((message) => message.type === "PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS");
  assert.equal(refreshMessage.forceRefresh, true);
});

test("manual-only mode hides LLM-specific sections when LLM settings are missing", async () => {
  const { elements } = await loadPopupModule({
    sendMessageImpl: async (message) => {
      if (message?.type === "PM_FETCH_ACTIVE_PAGE_QUERY_OPTIONS") {
        return {
          ok: true,
          data: {
            page: { title: "Will BTC hit 100k?" },
            options: [],
            fallbackUsed: false,
            llmConfigured: false,
            manualOnly: true,
          },
        };
      }

      if (message?.type === "PM_FETCH_NEWS_FOR_QUERY") {
        return {
          ok: true,
          data: {
            query: message.query,
            articles: [],
          },
        };
      }

      throw new Error(`Unexpected message type: ${message?.type}`);
    },
  });

  assert.equal(elements.get("fallback-row").classList.contains("hidden"), true);
  assert.equal(elements.get("llm-options-block").classList.contains("hidden"), true);
  assert.equal(elements.get("status-card").classList.contains("hidden"), true);
  assert.equal(elements.get("manual-only-hint").classList.contains("hidden"), false);
});
