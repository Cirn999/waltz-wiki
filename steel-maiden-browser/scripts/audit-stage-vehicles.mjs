import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { filterStageVehicles, initialFilters } from "../app/stageVehicles.ts";

const maidens = JSON.parse(fs.readFileSync(new URL("../public/data/maidens.json", import.meta.url))).rows;
const match = f => filterStageVehicles(maidens, { ...initialFilters, ...f });
for (const [id, traits] of [[9865,["抗泥沼","广阔适应"]],[6132,["抗起伏","抗冻结"]]]) {
  const has = selected => match({traits:selected,card:{...initialFilters.card,allowCrossCraftResistance:true}}).some(({m})=>m.id===id);
  assert.ok(traits.every(t=>has([t])));
  assert.equal(has(traits),false);
}
assert.ok(match({traits:["抗泥沼","抗灌木","抗风沙","抗潮湿"]}).some(({m})=>m.id===9865));
const early = match({card:{...initialFilters.card,stage:["N1"]},minRange:500});
assert.ok(early.length && early.every(p=>p.m.stage==="N1" && p.range>=500));

const dir = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shell = fs.existsSync(dir) && fs.readdirSync(dir).filter(x=>x.startsWith("chromium_headless_shell-"))
  .map(x=>path.join(dir,x,"chrome-headless-shell-win64","chrome-headless-shell.exe")).filter(p=>fs.existsSync(p)).sort().pop();
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || shell || undefined});
const errors = [];
try {
  for (const mobile of [false,true]) {
    const p = await browser.newPage({viewport:{width:mobile?390:1366,height:900},isMobile:mobile,hasTouch:mobile});
    p.setDefaultTimeout(7000);
    p.on("pageerror",e=>errors.push(e.message));
    const el = q=>p.locator(q);
    const click = target=>mobile ? target.tap() : target.click();
    const btn = name=>p.getByRole("button",{name,exact:true});
    async function open(id) {
      await p.goto((process.argv[2] ?? "http://127.0.0.1:3000/") + "?view=stages&map=" + id);
      await el(".stage-dialog[open] .sv").waitFor();
    }
    await open(2);
    assert.equal(await el(".sv-list,.sv-talents").count(),0);
    await click(btn("炮击 500 m"));
    const openFilter = async () => {
      await click(el(".sv .main-filter-launcher button"));
      await el(".filter-sheet").waitFor();
      assert.equal(await el(".filter-sheet .resistance-filter-group, .filter-sheet .resistance-domain-control, .filter-sheet .resistance-match-setting").count(),0);
      assert.doesNotMatch(await el(".filter-sheet").innerText(),/引擎抗性|车体抗性/);
    };
    await openFilter();
    await click(btn("N1"));
    await click(el(".filter-confirm"));
    assert.equal(await p.getByLabel("工艺期数上限").count(),0);
    assert.match(await el(".sv-count").innerText(),new RegExp("符合条件 "+early.length+" 名"));
    assert.deepEqual(await el(".sv-list strong").allTextContents(),early.slice(0,12).map(p=>p.m.tank));
    await click(el(".sv-list .table-game-avatar").first());
    await el(".detail-modal").waitFor();
    await p.keyboard.press("Escape");
    await el(".stage-dialog[open] .sv-list").waitFor();
    await openFilter();
    assert.equal(await btn("N1").getAttribute("aria-pressed"),"true");
    await click(el(".filter-reset"));
    await click(el(".filter-cancel"));
    await openFilter();
    assert.equal(await btn("N1").getAttribute("aria-pressed"),"true");
    await p.keyboard.press("Escape");
    await el(".stage-dialog[open] .sv-list").waitFor();
    assert.equal(await btn("炮击 500 m").getAttribute("aria-pressed"),"true");
    await open(23);
    await click(btn("抗泥沼"));
    await el(".sv-tools input").fill("PLZ05");
    await el(".sv-list strong").waitFor();
    await click(btn("广阔适应"));
    await el(".sv-empty").waitFor();
    await click(btn("抗泥沼"));
    assert.equal(await el(".sv-list strong").innerText(),"PLZ05");
    await open(106);
    await click(btn("抗突袭"));
    await click(btn("炮击 500 m"));
    await click(btn("下一个战斗节点"));
    assert.equal(await btn("炮击 2000 m").getAttribute("aria-pressed"),"true");
    assert.equal(await el(".sv-flags button[aria-pressed=true]").count(),1);
    await open(269);
    await click(el(".sv-show"));
    await el(".sv-list .atlas-talent-digit").first().waitFor();
    assert.equal(await el(".sv-list .atlas-talent-highlight").count(),0);
    await openFilter();
    await click(btn("演艺"));
    await click(el(".filter-confirm"));
    assert.equal(await btn("演艺").getAttribute("aria-pressed"),"true");
    await p.getByLabel("单人才艺最低等级").selectOption("2");
    await click(btn("抗泥沼"));
    const expected = maidens.filter(m=>m.implemented && m.classId<=6 && m.talents.some(t=>t.name==="演艺"&&t.level>=2) && m.bodyOptions.some(b=>b.resistance.includes("抗泥沼")));
    assert.match(await el(".sv-count").innerText(),new RegExp("符合条件 "+expected.length+" 名"));
    assert.match(await el(".sv-goal").innerText(),/演艺.*8/);
    for (const article of await el(".sv-list article").all()) {
      const tank = await article.locator("strong").innerText();
      const maiden = expected.find(m=>m.tank===tank);
      assert.ok(maiden);
      assert.deepEqual(await article.locator(".atlas-talent").evaluateAll(icons=>icons.map(i=>[i.dataset.talent,Number(i.dataset.level)])),maiden.talents.map(t=>[t.name,t.level]));
      assert.equal(await article.locator(".atlas-talent-highlight").count(),1);
      assert.equal(await article.locator(".atlas-talent-digit").count(),maiden.talents.length);
      assert.doesNotMatch(await article.innerText(),/演艺 \d|N\d · |车体|引擎|[一二三]期/);
    }
    await click(btn("演艺"));
    await openFilter();
    assert.equal(await btn("演艺").getAttribute("aria-pressed"),"false");
    await click(btn("演艺"));
    await click(el(".filter-confirm"));
    assert.equal(await btn("抗泥沼").getAttribute("aria-pressed"),"true");
    for (const width of mobile?[320,390]:[980,1366]) {
      await p.setViewportSize({width,height:850});
      assert.deepEqual(await el(".sv,.sv-list,.sv-tools,.sv-flags,.sv-top,.sv-list article,.sv .atlas-talents").evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className)),[]);
    }
    await el(".sv img").evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
    await open(291);
    await click(btn("炮击 8000 m"));
    await click(btn("全选抗性"));
    const long = match({minRange:8000,traits:["抗远隔","硬地适应","抗碎块"]});
    assert.ok(long.length);
    assert.match(await el(".sv-count").innerText(),new RegExp("符合条件 "+long.length+" 名"));
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log("Stage vehicle checks passed for desktop and touch.");
} finally {await browser.close();}
