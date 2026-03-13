const STORAGE_DEFAULTS = {
  opennewsToken: "",
  llmBaseUrl: "",
  llmApiKey: "",
  llmModel: "",
};

const form = document.getElementById("settings-form");
const tokenInput = document.getElementById("opennewsToken");
const llmBaseUrlInput = document.getElementById("llmBaseUrl");
const llmApiKeyInput = document.getElementById("llmApiKey");
const llmModelInput = document.getElementById("llmModel");
const resetButton = document.getElementById("reset-btn");
const testButton = document.getElementById("test-opennews-btn");
const statusNode = document.getElementById("status");
const debugNode = document.getElementById("debug-output");

init();

async function init() {
  await loadSettings();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveSettings();
  });

  resetButton.addEventListener("click", async () => {
    tokenInput.value = "";
    llmBaseUrlInput.value = "";
    llmApiKeyInput.value = "";
    llmModelInput.value = "";
    await saveSettings();
  });

  testButton.addEventListener("click", async () => {
    await saveSettings({ silent: true });
    await testToken();
  });
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(STORAGE_DEFAULTS);
  tokenInput.value = stored.opennewsToken || "";
  llmBaseUrlInput.value = stored.llmBaseUrl || "";
  llmApiKeyInput.value = stored.llmApiKey || "";
  llmModelInput.value = stored.llmModel || "";
}

async function saveSettings({ silent = false } = {}) {
  await chrome.storage.local.set({
    opennewsToken: tokenInput.value.trim(),
    llmBaseUrl: stripTrailingSlash(llmBaseUrlInput.value.trim()),
    llmApiKey: llmApiKeyInput.value.trim(),
    llmModel: llmModelInput.value.trim(),
  });

  if (!silent) {
    setStatus("Settings saved.");
  }
}

async function testToken() {
  setStatus("Testing token…");
  setDebug("");

  try {
    const response = await chrome.runtime.sendMessage({ type: "PM_TEST_OPENNEWS" });
    if (!response?.ok) {
      throw new Error(response?.error || "Token test failed.");
    }

    setStatus("OpenNews token works.");
    setDebug(JSON.stringify(response.data, null, 2));
  } catch (error) {
    setStatus(error?.message || String(error), true);
    setDebug("");
  }
}

function setStatus(message, isError = false) {
  statusNode.textContent = message;
  statusNode.dataset.error = isError ? "true" : "false";
}

function setDebug(text) {
  debugNode.textContent = text;
}

function stripTrailingSlash(value) {
  return String(value || "").replace(/\/+$/, "");
}
