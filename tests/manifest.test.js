const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

test("manifest configures popup-based Polymarket integration", () => {
  const manifestPath = path.join(__dirname, "..", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const contentScript = manifest.content_scripts?.[0];

  assert.ok(contentScript, "Expected one content script entry");
  assert.equal(manifest.action?.default_popup, "popup.html");
  assert.deepEqual(contentScript.matches, [
    "https://polymarket.com/*",
    "https://www.polymarket.com/*",
  ]);
  assert.equal("css" in contentScript, false);
});
