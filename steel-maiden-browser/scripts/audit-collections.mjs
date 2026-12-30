import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.join(process.env.LOCALAPPDATA, "ms-playwright");
const executablePath = path.join(root, fs.readdirSync(root).filter(x => x.startsWith("chromium_headless_shell-")).sort().at(-1), "chrome-headless-shell-win64", "chrome-headless-shell.exe");
const browser = await chromium.launch({ headless: true, executablePath });
try {
  const errors = [];
  fs.mkdirSync(".cache", {recursive: true});
  for (const width of [1440,390]) {
    const page = await browser.newPage({ viewport: {width, height: 950} });
    page.setDefaultTimeout(7000);
    page.on("pageerror", err => errors.push(err.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(process.argv[2] || "http://127.0.0.1:3100", { waitUntil:"networkidle" });
    const manual = async name => {
      await page.getByRole("button", {name:"手册",exact:true}).click();
      await page.getByRole("menuitem", {name}).click();
    };
    await manual(/^道具/);
    const search = page.getByRole("searchbox", {name:"搜索道具"});
    await search.fill("4502");
    await page.locator('[data-item-id="4502"] button', {hasText:"回复计算"}).click();
    const groups = page.locator(".collection-group");
    await groups.first().waitFor();
    assert.equal(await groups.count(),1);
    await search.fill("");
    assert.equal(await groups.count(),12);
    const counts = page.locator(".collection-count input");
    assert.equal(await counts.count(),36);
    await counts.nth(0).fill("1");
    await counts.nth(2).fill("1");
    await counts.nth(3).fill("2");
    const summary = page.locator(".collection-summary dd");
    assert.deepEqual(await summary.allTextContents(), ["+24","420","486"]);
    await page.evaluate(() => window.scrollTo(0,0));
    await page.waitForTimeout(400);
    await page.screenshot({path:".cache/collections-"+width+".png"});
    assert.ok(await page.locator(".item-archive").evaluate(e=>e.scrollWidth <= e.clientWidth + 1));
    await page.getByLabel("筛选掉落章节").selectOption("27-4");
    assert.ok(await groups.count() > 3);
    assert.deepEqual(await summary.allTextContents(), ["+24","420","486"]);
    await page.getByRole("button",{name:"清空数量"}).click();
    assert.deepEqual(await summary.allTextContents(), ["+0","0","0"]);
    await manual(/^科技/);
    const category = page.locator(".technology-primary-tabs button", {hasText:"车体"});
    await category.click();
    const tabs = page.locator(".technology-generation-tabs button");
    assert.equal(await tabs.count(),4);
    await tabs.nth(3).click();
    assert.equal(await page.locator('.technology-node').count(),18);
    assert.equal(await page.locator('.technology-node-rank[src$="kj-133.png"]').count(),18);
    assert.equal(await page.locator(".technology-level-table-wrap tbody tr").count(),16);
    assert.match(await page.locator(".technology-level-table-wrap").innerText(),/拓扑因子/);
    await page.screenshot({path:".cache/body4-"+width+".png"});
    const node = page.locator(".technology-node").first();
    await node.click();
    await node.click();
    await page.locator(".technology-detail-dialog").waitFor();
    assert.ok(await page.locator(".technology-maiden-matrix button").count() > 0);
    await page.locator(".technology-detail-dialog .modal-close").click();
    const airframe = page.locator(".technology-secondary-panel button", {hasText:"航空机身"});
    // Closing the modal can leave the pointer over the sticky navigation on narrow screens.
    await page.mouse.move(2, 500);
    await airframe.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await airframe.click();
    assert.equal(await tabs.count(),3);
    assert.equal(await tabs.nth(2).getAttribute("aria-pressed"),"true");
    await page.close();
    console.log("Verified collections and phase IV at",width);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }

