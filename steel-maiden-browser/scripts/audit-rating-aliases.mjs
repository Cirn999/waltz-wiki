import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

// Use a non-local hostname so the shared-site workflow runs entirely against fixtures.
const origin = "https://ratings.test/";
const address = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost"].includes(address.hostname));
const root = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const executablePath = fs.existsSync(root) ? path.join(root, fs.readdirSync(root).filter(x => x.startsWith("chromium_headless_shell-")).sort().at(-1), "chrome-headless-shell-win64/chrome-headless-shell.exe") : undefined;
const browser = await chromium.launch({ headless: true, executablePath });
const seed = JSON.parse(fs.readFileSync(new URL("../public/data/rating-table-live.json", import.meta.url)));
let shared = seed, commits = 0;
const html = seed.html.replaceAll("鼠式II型", "测试重坦").replaceAll("M47 ARLT", "测试中坦");
const errors = [];
async function open(width) {
  const page = await browser.newPage({ viewport: {width, height: 900} });
  page.setDefaultTimeout(9000);
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const req = route.request();
    if (!req.url().startsWith(origin)) return route.abort();
    const url = new URL(req.url());
    if (url.pathname === "/data/rating-table-live.json") return route.fulfill({json: shared});
    if (url.pathname === "/rating-sync.php") {
      const body = req.postDataJSON();
      assert.equal(body.key, "test-fixture");
      if (body.action === "prepare") return route.fulfill({json:{ok:true, wire:{...shared,html,revision:seed.revision+1},base:"round"}});
      assert.equal(body.action,"commit");
      assert.equal(body.base,"round");
      assert.equal(body.placements.PVE.length,118);
      assert.equal(body.placements.PVP.length,84);
      commits++;
      shared = {...seed,html,revision:body.revision,aliases:body.aliases};
      return route.fulfill({json:{ok:true,wire:shared}});
    }
    const response = await route.fetch({url:new URL(url.pathname.slice(1)+url.search,address).href});
    return route.fulfill({response});
  });
  await page.goto(origin);
  await page.getByRole("button",{name:"钢舞姬",exact:true}).click();
  await page.getByRole("menuitem",{name:/^评分表/}).click();
  const entry = page.locator(".rating-maintenance-entry");
  for(let i=0;i<5;i++) await entry.click();
  return page;
}
async function sync(page) {
  await page.getByLabel("评分表维护口令").fill("test-fixture");
  await page.getByRole("button",{name:"同步最新评分"}).click();
}
async function select(page,name,id) {
  const section=page.getByRole("region",{name:"匹配 "+name});
  await section.getByRole("searchbox").fill(String(id));
  await section.locator(".rating-choice").filter({hasText:"#"+id}).click();
}
try {
  const p=await open(390);
  await sync(p);
  const save=p.getByRole("button",{name:"确认匹配并保存评分"});
  await save.waitFor();
  assert.equal(await p.locator(".rating-alias").count(),2);
  assert.ok(await save.isDisabled());
  await p.getByRole("button",{name:"取消同步"}).click();
  assert.equal(commits,0);
  await sync(p);
  await select(p,"测试重坦",7491);
  await select(p,"测试中坦",9813);
  await save.click();
  await p.getByText(/对应同一位钢舞姬/).waitFor();
  assert.equal(commits,0);
  await p.getByRole("region",{name:"匹配 测试重坦"}).getByText("重选").click();
  await select(p,"测试重坦",9812);
  assert.ok(await p.locator(".rating-maintenance").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await save.click();
  await p.getByText(/已保存到服务器/).waitFor();
  assert.equal(commits,1);
  assert.equal(shared.aliases.length,2);
  await p.close();
  const fresh=await open(1440);
  await fresh.getByLabel("搜索钢舞姬").fill("测试重坦");
  await fresh.locator(".rating-member").filter({hasText:"鼠式重型坦克II型"}).waitFor();
  await sync(fresh);
  await fresh.getByText(/已保存到服务器/).waitFor();
  assert.equal(commits,2);
  await fresh.getByRole("checkbox",{name:/复核/}).check();
  await sync(fresh);
  await fresh.getByRole("region",{name:"匹配 测试重坦"}).getByText("重选").click();
  await select(fresh,"测试重坦",9812);
  await fresh.getByText("确认匹配并保存评分").click();
  await fresh.getByText(/已保存到服务器/).waitFor();
  assert.equal(commits,3);
  assert.deepEqual(errors,[]);
  console.log("Rating aliases passed: mobile, cancel, duplicates, reselect, second browser, reuse, review.");
} finally { await browser.close(); }
