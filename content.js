(() => {
  const MAX_PAGE_TEXT_LENGTH = 800;
  const ROOT_ID = "pmx-news-markers-root";
  const TOOLTIP_ID = "pmx-news-markers-tooltip";
  const TOOLTIP_HIDE_DELAY_MS = 120;
  let activeRouteKey = buildRouteKey();
  let hideTooltipTimer = null;

  installRouteChangeObservers();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    try {
      if (message?.type === "PM_GET_PAGE_CONTEXT") {
        sendResponse({ ok: true, data: getPageContext() });
        return false;
      }

      if (message?.type === "PM_RENDER_NEWS_MARKERS") {
        sendResponse({ ok: true, data: renderNewsMarkers(message) });
        return false;
      }
    } catch (error) {
      sendResponse({ ok: false, error: error?.message || String(error) });
      return false;
    }

    return false;
  });

  function getPageContext() {
    const pathname = location.pathname || "";
    const slug = extractSlugFromPath(pathname);
    const isPolymarketEvent = isPolymarketEventPage(pathname);

    return {
      url: location.href,
      slug,
      title: readPageTitle(),
      pageText: readPageText(),
      isPolymarketEvent,
    };
  }

  function buildRouteKey(pathname = location.pathname || "") {
    const slug = extractSlugFromPath(pathname);
    return slug ? `event:${slug}` : `path:${pathname}`;
  }

  function syncRouteState() {
    const nextRouteKey = buildRouteKey();
    if (nextRouteKey === activeRouteKey) {
      return;
    }

    activeRouteKey = nextRouteKey;
    clearMarkersRoot();
  }

  function installRouteChangeObservers() {
    if (typeof window === "undefined") {
      return;
    }

    const history = window.history;
    if (history?.pushState) {
      const originalPushState = history.pushState.bind(history);
      history.pushState = function patchedPushState(...args) {
        const result = originalPushState(...args);
        syncRouteState();
        return result;
      };
    }

    if (history?.replaceState) {
      const originalReplaceState = history.replaceState.bind(history);
      history.replaceState = function patchedReplaceState(...args) {
        const result = originalReplaceState(...args);
        syncRouteState();
        return result;
      };
    }

    if (typeof window.addEventListener === "function") {
      window.addEventListener("popstate", syncRouteState);
      window.addEventListener("hashchange", syncRouteState);
    }
  }

  function isPolymarketEventPage(pathname = location.pathname || "") {
    return Boolean(extractSlugFromPath(pathname));
  }

  function extractSlugFromPath(pathname = "") {
    const match = String(pathname).match(/^\/event\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function readPageTitle() {
    const heading = document.querySelector("h1")?.textContent;
    if (normalizeWhitespace(heading)) {
      return normalizeWhitespace(heading);
    }

    const ogTitle = document.querySelector('meta[property="og:title"]')?.content;
    if (normalizeWhitespace(ogTitle)) {
      return normalizeWhitespace(ogTitle);
    }

    return normalizeWhitespace(document.title) || "Polymarket event";
  }

  function readPageText() {
    const main = document.querySelector("main");
    const rawText = main?.innerText || main?.textContent || "";
    return normalizeWhitespace(rawText).slice(0, MAX_PAGE_TEXT_LENGTH);
  }

  function findChartHost() {
    const candidates = Array.from(document.querySelectorAll("main svg, main canvas"));
    if (!candidates.length) {
      return null;
    }

    return candidates
      .map((node) => ({
        node,
        rect: typeof node.getBoundingClientRect === "function" ? node.getBoundingClientRect() : null,
      }))
      .filter((entry) => entry.rect && entry.rect.width >= 200 && entry.rect.height >= 120)
      .sort((left, right) => (right.rect.width * right.rect.height) - (left.rect.width * left.rect.height))[0]?.node || null;
  }

  function renderNewsMarkers(payload) {
    const articles = normalizeArticles(payload?.articles);
    if (!articles.length) {
      clearMarkersRoot();
      return { rendered: false, reason: "no-timestamped-articles" };
    }

    const chartHost = findChartHost();
    if (!chartHost) {
      return renderInlineNewsMarkers(articles);
    }

    const chartRect = chartHost.getBoundingClientRect();
    const root = ensureMarkersRoot(document.body);
    const range = inferTimelineRange(articles);
    root.__pmxArticles = articles;

    root.style.position = "absolute";
    root.style.left = `${chartRect.left + (window.scrollX || 0)}px`;
    root.style.top = `${chartRect.top + (window.scrollY || 0)}px`;
    root.style.width = `${chartRect.width}px`;
    root.style.height = `${chartRect.height}px`;
    root.style.pointerEvents = "none";
    root.style.overflow = "visible";
    root.style.zIndex = "2147483646";

    root.innerHTML = articles
      .map((article) => renderMarker(article, chartRect.width, chartRect.height, range))
      .join("");

    return {
      rendered: true,
      markerCount: articles.length,
      layout: "chart",
    };
  }

  function getMarkersRoot() {
    return document.getElementById(ROOT_ID);
  }

  function ensureMarkersRoot(parent = document.body) {
    const existing = getMarkersRoot();
    if (existing) {
      if (existing.parentNode !== parent) {
        existing.remove();
        appendRootToParent(existing, parent);
      }
      return existing;
    }

    const root = document.createElement("div");
    root.id = ROOT_ID;
    root.addEventListener("mouseover", handleMarkerHover);
    root.addEventListener("mouseout", handleMarkerLeave);
    root.addEventListener("click", handleMarkerClick);
    appendRootToParent(root, parent);
    return root;
  }

  function appendRootToParent(root, parent) {
    if (!parent) {
      document.body.appendChild(root);
      return;
    }

    const anchor = parent.__pmxInsertAfterAnchor;
    if (anchor?.parentNode === parent && typeof parent.insertBefore === "function") {
      const siblings = Array.from(parent.children || []);
      const anchorIndex = siblings.indexOf(anchor);
      const nextSibling = anchorIndex >= 0 ? siblings[anchorIndex + 1] || null : null;
      parent.insertBefore(root, nextSibling);
      return;
    }

    parent.appendChild(root);
  }

  function clearMarkersRoot() {
    const root = getMarkersRoot();
    if (root) {
      root.__pmxArticles = [];
      root.remove();
    }
    hideMarkerTooltip();
  }

  function normalizeArticles(articles) {
    return Array.isArray(articles)
      ? articles
        .map((article, index) => ({
          index,
          title: normalizeWhitespace(article?.title),
          url: String(article?.url || ""),
          source: normalizeWhitespace(article?.source),
          summary: normalizeWhitespace(article?.summary),
          aiScore: normalizeAiScore(article?.aiScore),
          timestamp: parseTimestamp(article?.publishedAt),
          publishedAt: normalizeWhitespace(article?.publishedAt),
        }))
        .filter((article) => article.title && article.url && Number.isFinite(article.timestamp))
      : [];
  }

  function parseTimestamp(value) {
    if (value === null || value === undefined || value === "") {
      return NaN;
    }

    if (typeof value === "number") {
      return Number.isFinite(value) ? value : NaN;
    }

    const parsed = Date.parse(String(value));
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function inferTimelineRange(articles) {
    const timestamps = articles.map((article) => article.timestamp).sort((left, right) => left - right);
    const start = timestamps[0];
    const end = timestamps[timestamps.length - 1];

    if (start === end) {
      return {
        start: start - 30 * 60 * 1000,
        end: end + 30 * 60 * 1000,
      };
    }

    return { start, end };
  }

  function renderMarker(article, width, height, range) {
    const position = clamp((article.timestamp - range.start) / (range.end - range.start), 0, 1);
    const x = Math.round(position * Math.max(width - 18, 0));
    const y = height + 14;
    const scoreLabel = article.aiScore === null ? "" : String(article.aiScore);
    const palette = getMarkerPalette(article.aiScore);

    return `
      <button
        type="button"
        data-pmx-marker="true"
        data-pmx-marker-index="${article.index}"
        style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);min-width:18px;height:18px;padding:0 5px;border:0;border-radius:999px;background:${palette.background};box-shadow:0 0 0 2px rgba(255,255,255,0.92),0 6px 16px rgba(15,23,42,0.35);pointer-events:auto;cursor:pointer;font-size:10px;font-weight:700;line-height:18px;color:${palette.foreground};text-align:center;"
      >${escapeHtml(scoreLabel)}</button>
    `;
  }

  function renderInlineNewsMarkers(articles) {
    const anchor = findInlineMarkerAnchor();
    if (!anchor) {
      clearMarkersRoot();
      return { rendered: false, reason: "inline-anchor-not-found" };
    }

    const parent = anchor.parentNode || document.body;
    parent.__pmxInsertAfterAnchor = anchor;
    const root = ensureMarkersRoot(parent);
    root.__pmxArticles = articles;
    root.style.position = "relative";
    root.style.left = "";
    root.style.top = "";
    root.style.width = "auto";
    root.style.height = "auto";
    root.style.display = "flex";
    root.style.flexWrap = "wrap";
    root.style.gap = "8px";
    root.style.marginTop = "8px";
    root.style.marginBottom = "4px";
    root.style.pointerEvents = "auto";
    root.style.overflow = "visible";
    root.style.zIndex = "2147483646";
    root.innerHTML = articles.map((article) => renderInlineMarker(article)).join("");

    return {
      rendered: true,
      markerCount: articles.length,
      layout: "inline",
    };
  }

  function findInlineMarkerAnchor() {
    return document.querySelector("h1") || document.querySelector("main") || document.body;
  }

  function renderInlineMarker(article) {
    const scoreLabel = article.aiScore === null ? "" : String(article.aiScore);
    const palette = getMarkerPalette(article.aiScore);
    return `
      <button
        type="button"
        data-pmx-marker="true"
        data-pmx-marker-index="${article.index}"
        style="position:relative;min-width:18px;height:18px;padding:0 5px;border:0;border-radius:999px;background:${palette.background};box-shadow:0 0 0 2px rgba(255,255,255,0.92),0 6px 16px rgba(15,23,42,0.18);pointer-events:auto;cursor:pointer;font-size:10px;font-weight:700;line-height:18px;color:${palette.foreground};text-align:center;"
      >${escapeHtml(scoreLabel)}</button>
    `;
  }

  function getTooltipRoot() {
    return document.getElementById(TOOLTIP_ID);
  }

  function ensureTooltipRoot() {
    const existing = getTooltipRoot();
    if (existing) {
      return existing;
    }

    const tooltip = document.createElement("div");
    tooltip.id = TOOLTIP_ID;
    tooltip.style.position = "fixed";
    tooltip.style.display = "none";
    tooltip.style.maxWidth = "320px";
    tooltip.style.padding = "10px 12px";
    tooltip.style.borderRadius = "12px";
    tooltip.style.background = "rgba(15,23,42,0.96)";
    tooltip.style.color = "#f8fafc";
    tooltip.style.boxShadow = "0 18px 40px rgba(15,23,42,0.35)";
    tooltip.style.fontSize = "12px";
    tooltip.style.lineHeight = "1.45";
    tooltip.style.pointerEvents = "auto";
    tooltip.style.zIndex = "2147483647";
    tooltip.addEventListener("mouseenter", clearScheduledTooltipHide);
    tooltip.addEventListener("mouseleave", scheduleHideMarkerTooltip);
    document.body.appendChild(tooltip);
    return tooltip;
  }

  function showMarkerTooltip(article, rect) {
    if (!article || !rect) {
      return;
    }

    clearScheduledTooltipHide();
    const tooltip = ensureTooltipRoot();
    tooltip.innerHTML = buildTooltipHtml(article);
    tooltip.style.display = "block";
    tooltip.style.left = `${Math.round(rect.left + (rect.width / 2))}px`;
    tooltip.style.top = `${Math.round(rect.bottom + 10)}px`;
    tooltip.style.transform = "translate(-50%, 0)";
  }

  function clearScheduledTooltipHide() {
    if (hideTooltipTimer === null) {
      return;
    }

    clearTimeout(hideTooltipTimer);
    hideTooltipTimer = null;
  }

  function scheduleHideMarkerTooltip() {
    clearScheduledTooltipHide();
    hideTooltipTimer = setTimeout(() => {
      hideTooltipTimer = null;
      hideMarkerTooltip();
    }, TOOLTIP_HIDE_DELAY_MS);
  }

  function hideMarkerTooltip() {
    clearScheduledTooltipHide();
    const tooltip = getTooltipRoot();
    if (!tooltip) {
      return;
    }
    tooltip.style.display = "none";
  }

  function handleMarkerHover(event) {
    const marker = event.target?.closest?.("[data-pmx-marker-index]");
    if (!marker) {
      return;
    }

    clearScheduledTooltipHide();
    const root = getMarkersRoot();
    const articles = Array.isArray(root?.__pmxArticles) ? root.__pmxArticles : [];
    const index = Number(marker.getAttribute("data-pmx-marker-index"));
    const article = Number.isInteger(index) ? articles[index] : null;
    if (!article) {
      return;
    }

    showMarkerTooltip(article, marker.getBoundingClientRect());
  }

  function handleMarkerLeave(event) {
    const marker = event.target?.closest?.("[data-pmx-marker-index]");
    if (!marker) {
      return;
    }

    const relatedTarget = event.relatedTarget;
    if (relatedTarget?.closest?.("[data-pmx-marker-index]") === marker) {
      return;
    }

    if (relatedTarget?.id === TOOLTIP_ID || relatedTarget?.closest?.(`#${TOOLTIP_ID}`)) {
      return;
    }

    scheduleHideMarkerTooltip();
  }

  function handleMarkerClick(event) {
    const marker = event.target?.closest?.("[data-pmx-marker-index]");
    if (!marker) {
      return;
    }

    const root = getMarkersRoot();
    const articles = Array.isArray(root?.__pmxArticles) ? root.__pmxArticles : [];
    const index = Number(marker.getAttribute("data-pmx-marker-index"));
    const article = Number.isInteger(index) ? articles[index] : null;
    if (!article?.url) {
      return;
    }

    openMarkerArticle(article.url);
  }

  function openMarkerArticle(url) {
    if (!normalizeWhitespace(url)) {
      return;
    }

    if (typeof window.open === "function") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    location.href = url;
  }

  function buildTooltipHtml(article) {
    const meta = [article.source, article.publishedAt].filter(Boolean).join(" · ");
    return [
      `<div style="font-weight:700;margin-bottom:6px;">${escapeHtml(article.title)}</div>`,
      meta ? `<div style="opacity:0.78;margin-bottom:6px;">${escapeHtml(meta)}</div>` : "",
      article.summary ? `<div>${escapeHtml(article.summary)}</div>` : "",
    ].join("");
  }

  function normalizeAiScore(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return null;
    }
    return Math.round(number);
  }

  function getMarkerPalette(score) {
    if (!Number.isFinite(score)) {
      return {
        background: "#cbd5e1",
        foreground: "#0f172a",
      };
    }

    if (score >= 80) {
      return {
        background: "#22c55e",
        foreground: "#052e16",
      };
    }

    if (score >= 60) {
      return {
        background: "#f59e0b",
        foreground: "#451a03",
      };
    }

    return {
      background: "#ef4444",
      foreground: "#450a0a",
    };
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeWhitespace(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }
})();
