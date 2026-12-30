import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { openAttributeTable } from "./audit-table-setup.mjs";

const base = process.argv[2] || "http://127.0.0.1:3100/";
const dir = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
const shell = process.platform === "win32" && fs.existsSync(dir)
  ? fs.readdirSync(dir).filter(x => x.startsWith("chromium_headless_shell-")).sort().pop() : null;
const browser = await chromium.launch({ headless: true, executablePath: shell
  ? path.join(dir, shell, "chrome-headless-shell-win64", "chrome-headless-shell.exe") : undefined });
const stats = ["802", "783", "428", "130", "323", "140", "100", "130"];
const rules = "loadout-rules", colonization = "colonization-catalog";
try {
  for (const persistent of [false, true]) {
    const page = await browser.newPage();
    const calls = new Map();
    const urls = [];
    page.on("request", request => {
      const u = new URL(request.url());
      if (u.pathname.includes("/data/") && u.pathname.endsWith(".json") && !u.pathname.endsWith("rating-table-live.json")) urls.push(u);
    });
    for (const [file, field] of [[colonization, "rows"], [rules, "cards"], ["growth-curves", "rows"]]) {
      await page.route("**/data/" + file + ".json*", async route => {
        const count = (calls.get(file) ?? 0) + 1;
        calls.set(file, count);
        if (count > (persistent && file === rules ? 2 : 1)) return route.continue();
        const payload = JSON.parse(fs.readFileSync(new URL("../public/data/" + file + ".json", import.meta.url), "utf8"));
        delete payload[field][8431];
        await route.fulfill({ json: payload });
      });
    }
    await page.goto(base, { waitUntil: "networkidle" });
    await openAttributeTable(page);
    await page.locator(".search-box input").fill("普希");
    await page.locator(".search-box button").click();
    await page.locator('tr[data-maiden-id="8431"] .table-avatar').click();
    await page.locator(".detail-modal .colonization-level-control").first().waitFor();
    assert.equal(await page.locator(".detail-modal .colonization-level-control").count(), 6);
    await page.getByRole("button", { name: "耐久强殖等级加一", exact: true }).click();
    assert.match(await page.locator(".detail-modal .colonization-stat-value").first().innerText(), /\+95/);
    await page.locator(".detail-modal .detail-actions button", { hasText: "配装模拟" }).click();
    if (persistent) {
      const alert = page.locator(".sim-growth-status[role=alert]");
      await alert.waitFor();
      assert.match(await alert.innerText(), /版本不一致/);
      assert.equal(calls.get(rules), 2);
      await alert.getByRole("button", { name: "重试" }).click();
    }
    await page.waitForFunction(() => /\d/.test(document.querySelector(".sim-stat strong")?.textContent || ""));
    assert.deepEqual(await page.locator(".sim-stat:not(.sim-grade) strong").allTextContents(), stats);
    assert.equal(calls.get(rules), persistent ? 3 : 2);
    assert.equal(calls.get(colonization), 2);
    assert.equal(calls.get("growth-curves"), 2);
    assert.ok(urls.every(url => url.searchParams.get("v")), "All static JSON requests are versioned");
    assert.equal(new Set(urls.map(url => url.searchParams.get("v"))).size, 1);
    assert.ok(urls.filter(url => url.pathname.endsWith("/loadout-rules.json")).slice(1).every(url => url.searchParams.has("retry")));
    console.log("Corrected mismatched datasets", Object.fromEntries(calls), "manual retry", persistent);
    await page.close();
  }
} finally {
  await browser.close();
}
