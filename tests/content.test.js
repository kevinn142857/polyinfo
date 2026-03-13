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
  };
}

function createElement(tagName, options = {}) {
  const children = [];
  const selectors = new Map();
  const style = {};
  const listeners = new Map();
  let innerHTML = "";
  let textContent = options.textContent || "";

  const element = {
    tagName: String(tagName || "div").toUpperCase(),
    id: options.id || "",
    className: options.className || "",
    dataset: {},
    style,
    children,
    classList: createClassList(),
    parentNode: null,
    ownerDocument: null,
    title: "",
    appendChild(child) {
      if (child.parentNode && child.parentNode !== this) {
        child.remove();
      }
      child.parentNode = this;
      child.ownerDocument = this.ownerDocument;
      children.push(child);
      return child;
    },
    insertBefore(child, referenceNode) {
      if (child.parentNode && child.parentNode !== this) {
        child.remove();
      }
      child.parentNode = this;
      child.ownerDocument = this.ownerDocument;
      if (!referenceNode) {
        children.push(child);
        return child;
      }
      const index = children.indexOf(referenceNode);
      if (index === -1) {
        children.push(child);
        return child;
      }
      children.splice(index, 0, child);
      return child;
    },
    remove() {
      if (!this.parentNode) {
        return;
      }
      const siblings = this.parentNode.children;
      const index = siblings.indexOf(this);
      if (index >= 0) {
        siblings.splice(index, 1);
      }
      this.parentNode = null;
    },
    querySelector(selector) {
      return selectors.get(selector) || null;
    },
    querySelectorAll(selector) {
      const value = selectors.get(selector);
      if (!value) {
        return [];
      }
      return Array.isArray(value) ? value : [value];
    },
    setSelector(selector, value) {
      selectors.set(selector, value);
    },
    getBoundingClientRect() {
      return options.rect || {
        left: 100,
        top: 120,
        width: 640,
        height: 260,
        right: 740,
        bottom: 380,
      };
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
    get innerText() {
      return textContent;
    },
    set innerText(value) {
      textContent = String(value);
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) {
        listeners.set(type, []);
      }
      listeners.get(type).push(listener);
    },
    dispatchEvent(event) {
      const handlers = listeners.get(event?.type) || [];
      handlers.forEach((handler) => handler.call(this, event));
      return true;
    },
  };

  return element;
}

function createDocument({
  pathname = "/event/test-market",
  title = "Fallback title",
  heading = "Test market",
  mainText = "Market details",
  hasChart = true,
} = {}) {
  const document = {
    title,
    body: createElement("body"),
    head: createElement("head"),
    createElement(tagName) {
      const element = createElement(tagName);
      element.ownerDocument = document;
      return element;
    },
    addEventListener() {},
    querySelector(selector) {
      if (selector === "h1") {
        return heading ? headingElement : null;
      }
      if (selector === "main") {
        return mainElement;
      }
      if (selector === 'meta[property="og:title"]') {
        return metaElement;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "main svg, main canvas") {
        return chartSurface ? [chartSurface] : [];
      }
      return [];
    },
    getElementById(id) {
      return document.body.children.find((child) => child.id === id) || null;
    },
  };

  const headingElement = createElement("h1", { textContent: heading });
  const metaElement = { content: "Meta market title" };
  const mainElement = createElement("main", { textContent: mainText });
  const chartSurface = hasChart ? createElement("svg", {
    rect: {
      left: 120,
      top: 160,
      width: 700,
      height: 280,
      right: 820,
      bottom: 440,
    },
  }) : null;

  document.body.ownerDocument = document;
  document.head.ownerDocument = document;
  mainElement.ownerDocument = document;
  headingElement.ownerDocument = document;
  if (chartSurface) {
    chartSurface.ownerDocument = document;
  }

  if (chartSurface) {
    mainElement.appendChild(chartSurface);
  }
  document.body.appendChild(headingElement);
  document.body.appendChild(mainElement);

  return { document, chartSurface };
}

function loadContentModule({ pathname, title, heading, mainText, scrollX = 0, scrollY = 0, hasChart = true } = {}) {
  const contentPath = path.join(__dirname, "..", "content.js");
  let source = fs.readFileSync(contentPath, "utf8");

  source = source.replace(
    /\n\}\)\(\);\s*$/,
    "\n  globalThis.__pmxExports = { getPageContext, isPolymarketEventPage, extractSlugFromPath, renderNewsMarkers, getMarkersRoot, findChartHost, showMarkerTooltip, hideMarkerTooltip, getTooltipRoot, syncRouteState, handleMarkerClick, handleMarkerLeave };\n})();\n"
  );

  const { document, chartSurface } = createDocument({ pathname, title, heading, mainText, hasChart });
  const listeners = [];
  const location = {
    href: `https://polymarket.com${pathname || "/event/test-market"}`,
    pathname: pathname || "/event/test-market",
  };

  const context = {
    console,
    document,
    location,
    setTimeout,
    clearTimeout,
    window: {
      location,
      history: {
        pushState(_state, _title, url) {
          if (typeof url === "string") {
            location.pathname = url;
            location.href = `https://polymarket.com${url}`;
          }
        },
        replaceState(_state, _title, url) {
          if (typeof url === "string") {
            location.pathname = url;
            location.href = `https://polymarket.com${url}`;
          }
        },
      },
      scrollX,
      scrollY,
      open: (...args) => {
        context.__windowOpenCalls.push(args);
      },
      addEventListener() {},
      removeEventListener() {},
    },
    chrome: {
      runtime: {
        onMessage: {
          addListener(handler) {
            listeners.push(handler);
          },
        },
      },
    },
  };
  context.__windowOpenCalls = [];

  context.globalThis = context;

  vm.createContext(context);
  vm.runInContext(source, context);
  return {
    exports: context.__pmxExports,
    document,
    chartSurface,
    listeners,
    location,
    window: context.window,
    windowOpenCalls: context.__windowOpenCalls,
  };
}

test("extractSlugFromPath returns the event slug", () => {
  const { exports } = loadContentModule();
  assert.equal(exports.extractSlugFromPath("/event/will-btc-hit-100k"), "will-btc-hit-100k");
});

test("isPolymarketEventPage returns true for event pages", () => {
  const { exports } = loadContentModule({ pathname: "/event/will-btc-hit-100k" });
  assert.equal(exports.isPolymarketEventPage(), true);
});

test("getPageContext prefers the page heading for title", () => {
  const { exports } = loadContentModule({
    pathname: "/event/will-btc-hit-100k",
    title: "Document title",
    heading: "Will BTC hit 100k?",
    mainText: "Volume comments order book",
  });

  const context = exports.getPageContext();

  assert.equal(context.isPolymarketEvent, true);
  assert.equal(context.slug, "will-btc-hit-100k");
  assert.equal(context.title, "Will BTC hit 100k?");
  assert.match(context.pageText, /Volume comments order book/);
});

test("getPageContext marks non-event pages as invalid", () => {
  const { exports } = loadContentModule({
    pathname: "/markets",
    title: "Markets",
    heading: "",
    mainText: "General page",
  });

  const context = exports.getPageContext();

  assert.equal(context.isPolymarketEvent, false);
  assert.equal(context.slug, null);
});

test("findChartHost picks the chart surface from the main content", () => {
  const { exports, chartSurface } = loadContentModule();
  assert.equal(exports.findChartHost(), chartSurface);
});

test("renderNewsMarkers creates an overlay outside the chart subtree", () => {
  const { exports, document, chartSurface } = loadContentModule();

  const result = exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  assert.equal(result.rendered, true);
  const root = exports.getMarkersRoot();
  assert.ok(root, "expected markers root to exist");
  assert.equal(root.parentNode, document.body);
  assert.notEqual(root.parentNode, chartSurface);
  assert.match(root.innerHTML, /data-pmx-marker-index="0"/);
  assert.match(root.innerHTML, />87</);
  assert.match(root.innerHTML, /background:#22c55e/);
});

test("renderNewsMarkers places marker pins below the chart time axis", () => {
  const { exports } = loadContentModule();

  const result = exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  assert.equal(result.rendered, true);
  const root = exports.getMarkersRoot();
  assert.ok(root, "expected markers root to exist");
  assert.match(root.innerHTML, /top:29\dpx/);
});

test("renderNewsMarkers positions the overlay in document coordinates so markers scroll with the page", () => {
  const { exports } = loadContentModule({ scrollX: 24, scrollY: 180 });

  const result = exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  assert.equal(result.rendered, true);
  const root = exports.getMarkersRoot();
  assert.ok(root, "expected markers root to exist");
  assert.equal(root.style.position, "absolute");
  assert.equal(root.style.left, "144px");
  assert.equal(root.style.top, "340px");
});

test("renderNewsMarkers falls back to an inline marker row under the page title when no chart exists", () => {
  const { exports, document } = loadContentModule({ hasChart: false });

  const result = exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  assert.equal(result.rendered, true);
  assert.equal(result.layout, "inline");
  const root = exports.getMarkersRoot();
  assert.ok(root, "expected inline markers root to exist");
  assert.equal(root.style.position, "relative");
  assert.equal(root.style.display, "flex");
  assert.equal(root.style.marginTop, "8px");
  assert.equal(document.body.children[1], root);
  assert.match(root.innerHTML, />87</);
});

test("marker palette changes with AI score bands", () => {
  const { exports } = loadContentModule();

  exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "High",
        url: "https://example.com/high",
        publishedAt: "2026-03-13T10:00:00Z",
        aiScore: 90,
      },
      {
        title: "Medium",
        url: "https://example.com/medium",
        publishedAt: "2026-03-13T11:00:00Z",
        aiScore: 70,
      },
      {
        title: "Low",
        url: "https://example.com/low",
        publishedAt: "2026-03-13T12:00:00Z",
        aiScore: 40,
      },
    ],
  });

  const root = exports.getMarkersRoot();
  assert.match(root.innerHTML, /background:#22c55e/);
  assert.match(root.innerHTML, /background:#f59e0b/);
  assert.match(root.innerHTML, /background:#ef4444/);
});

test("content script message handler renders marker pins for timestamped articles", () => {
  const { document, listeners } = loadContentModule();
  const handler = listeners[0];

  const response = [];
  handler(
    {
      type: "PM_RENDER_NEWS_MARKERS",
      query: "BTC",
      articles: [
        {
          title: "First article",
          url: "https://example.com/1",
          publishedAt: "2026-03-13T09:00:00Z",
          source: "Source A",
          summary: "Summary A",
        },
        {
          title: "Second article",
          url: "https://example.com/2",
          publishedAt: "2026-03-13T11:00:00Z",
          source: "Source B",
          summary: "Summary B",
        },
      ],
    },
    null,
    (value) => response.push(value)
  );

  const root = document.getElementById("pmx-news-markers-root");
  assert.ok(root, "expected markers root after render message");
  assert.match(root.innerHTML, /data-pmx-marker/);
  assert.match(root.innerHTML, /left:/);
  assert.equal(response[0].ok, true);
});

test("custom tooltip appears for a hovered marker and hides afterwards", () => {
  const { exports } = loadContentModule();
  const article = {
    title: "BTC jumps",
    url: "https://example.com/btc",
    publishedAt: "2026-03-13T10:00:00Z",
    source: "Example",
    summary: "Short summary",
  };

  exports.renderNewsMarkers({
    query: "BTC",
    articles: [article],
  });

  exports.showMarkerTooltip(article, {
    left: 240,
    top: 320,
    width: 18,
    height: 18,
  });

  const tooltip = exports.getTooltipRoot();
  assert.ok(tooltip, "expected tooltip root to exist");
  assert.equal(tooltip.style.display, "block");
  assert.equal(tooltip.style.pointerEvents, "auto");
  assert.match(tooltip.innerHTML, /BTC jumps/);
  assert.match(tooltip.innerHTML, /Short summary/);

  exports.hideMarkerTooltip();
  assert.equal(tooltip.style.display, "none");
});

test("moving from a marker onto the tooltip keeps the tooltip visible", async () => {
  const { exports } = loadContentModule();
  const article = {
    title: "BTC jumps",
    url: "https://example.com/btc",
    publishedAt: "2026-03-13T10:00:00Z",
    source: "Example",
    summary: "Short summary",
  };

  exports.showMarkerTooltip(article, {
    left: 240,
    top: 320,
    width: 18,
    height: 18,
  });

  const tooltip = exports.getTooltipRoot();
  exports.handleMarkerLeave({
    target: {
      closest(selector) {
        return selector === "[data-pmx-marker-index]" ? {} : null;
      },
    },
    relatedTarget: {
      id: "pmx-news-markers-tooltip",
      closest(selector) {
        return selector === "#pmx-news-markers-tooltip" ? tooltip : null;
      },
    },
  });

  assert.equal(tooltip.style.display, "block");

  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(tooltip.style.display, "block");
});

test("entering the tooltip cancels a pending hide scheduled after leaving a marker", async () => {
  const { exports } = loadContentModule();
  const article = {
    title: "BTC jumps",
    url: "https://example.com/btc",
    publishedAt: "2026-03-13T10:00:00Z",
    source: "Example",
    summary: "Short summary",
  };

  exports.showMarkerTooltip(article, {
    left: 240,
    top: 320,
    width: 18,
    height: 18,
  });

  const tooltip = exports.getTooltipRoot();
  exports.handleMarkerLeave({
    target: {
      closest(selector) {
        return selector === "[data-pmx-marker-index]" ? {} : null;
      },
    },
    relatedTarget: null,
  });

  tooltip.dispatchEvent({ type: "mouseenter" });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(tooltip.style.display, "block");
});

test("clicking a marker opens the linked news article in a new tab", () => {
  const { exports, windowOpenCalls } = loadContentModule();

  exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  const marker = {
    getAttribute(name) {
      return name === "data-pmx-marker-index" ? "0" : null;
    },
  };

  exports.handleMarkerClick({
    target: {
      closest(selector) {
        return selector === "[data-pmx-marker-index]" ? marker : null;
      },
    },
  });

  assert.deepEqual(windowOpenCalls[0], ["https://example.com/btc", "_blank", "noopener,noreferrer"]);
});

test("route changes clear stale markers when leaving an event page", () => {
  const { exports, document, location } = loadContentModule({
    pathname: "/event/will-btc-hit-100k",
  });

  exports.renderNewsMarkers({
    query: "BTC",
    articles: [
      {
        title: "BTC jumps",
        url: "https://example.com/btc",
        publishedAt: "2026-03-13T10:00:00Z",
        source: "Example",
        summary: "Short summary",
        aiScore: 87,
      },
    ],
  });

  assert.ok(document.getElementById("pmx-news-markers-root"), "expected markers before route change");
  location.pathname = "/markets";
  location.href = "https://polymarket.com/markets";
  exports.syncRouteState();

  assert.equal(document.getElementById("pmx-news-markers-root"), null);
  assert.equal(exports.getTooltipRoot(), null);
});
