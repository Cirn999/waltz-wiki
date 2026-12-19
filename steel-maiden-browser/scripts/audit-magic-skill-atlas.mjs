import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:3000";
const root = path.resolve(import.meta.dirname, "..");
const rows = JSON.parse(fs.readFileSync(path.join(root, "public/data/maidens.json"), "utf8")).rows;
const directory = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shell = fs.existsSync(directory) && fs.readdirSync(directory)
  .filter((n) => n.startsWith("chromium_headless_shell-"))
  .map((n) => path.join(directory, n, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
  .filter((p) => fs.existsSync(p)).sort().pop();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || shell || undefined });
const errors = [];
const expected = new Map();
for (const row of rows.filter((row) => row.implemented)) {
  for (const skill of row.magicOrdnance) {
    const group = expected.get(skill.skillId) ?? { skill, tanks: [] };
    group.tanks.push(row.tank);
    expected.set(skill.skillId, group);
  }
}
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({ viewport: mobile ? {width:390,height:844} : {width:1380,height:876}, isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page.locator(".atlas-album-avatars").waitFor();
    const menu = page.getByRole("button", {name:"钢舞姬",exact:true});
    if (mobile) await menu.tap(); else await menu.hover();
    const nav = page.getByRole("menuitem",{name:/魔改技能图鉴/});
    if (mobile) await nav.tap(); else await nav.click();
    const options = page.locator(".msa-options button");
    const titles = page.locator(".msa-roster li > span");
    const portraits = page.locator(".msa-roster button.table-game-avatar");
    const find = page.locator(".msa-catalog input[type=search]");
    await options.first().waitFor();
    assert.equal(await options.count(),expected.size);
    assert.equal(await page.locator(".msa-levels button").count(),11);
    if (!mobile) {
      for (const {skill,tanks} of expected.values()) {
        await options.filter({hasText:skill.name}).click();
        assert.equal(await page.locator(".msa-info h2").innerText(),skill.name);
        assert.deepEqual(await titles.allTextContents(),tanks);
        assert.equal(await portraits.locator(".table-portrait-head").count(),tanks.length);
      }
      await page.getByRole("button",{name:"接近",exact:true}).click();
      assert.equal(await options.count(),[...expected.values()].filter(({skill})=>skill.levels[0].timing.startsWith("接近")).length);
      await page.getByRole("button",{name:"全部",exact:true}).click();
      await find.fill("无此技能");
      assert.equal(await options.count(),0);
      await page.getByRole("button",{name:"清除筛选"}).click();
      await find.fill("降低穿甲");
    } else {
      await find.fill("蝙蝠炸弹");
    }
    await page.getByRole("heading",{name:"蝙蝠炸弹"}).waitFor();
    await page.getByRole("button",{name:"技能 11 级"}).click();
    assert.equal(await page.locator(".msa-description p").first().innerText(),expected.get(6042).skill.levels[10].effect);
    await page.locator(".msa-toolbar select").selectOption({label:"装甲车"});
    await page.getByPlaceholder("搜索车名或人名").fill("尤兰达");
    assert.deepEqual(await titles.allTextContents(),["M3A1轮式侦察车"]);
    if (mobile) await portraits.first().tap(); else await portraits.first().click();
    await page.getByRole("dialog",{name:/M3A1轮式侦察车/}).waitFor();
    assert.equal(await page.locator(".detail-modal .magic-skill-picker .active strong").innerText(),"蝙蝠炸弹");
    const panel = page.locator(".detail-modal .magic-detail-panel");
    const input = panel.locator(".magic-level-stepper input");
    assert.equal(await input.inputValue(), "11");
    assert.equal(await panel.getByRole("button", {name:"提高魔改等级"}).isDisabled(), true);
    assert.equal(await panel.locator(".magic-detail-block").first().locator("p").nth(1).innerText(),expected.get(6042).skill.levels[10].effect);
    assert.equal(await panel.locator(".magic-bonus-list em").filter({hasText:"165%"}).count(),6);
    for (const kind of ["辎械", "战术"]) {
      await page.locator(".magic-kind-tabs button").filter({hasText:kind}).click();
      assert.equal(await input.inputValue(),"11");
      const rows = panel.locator(".magic-level-table tbody tr");
      assert.equal(await rows.count(),11);
      assert.equal(await rows.last().getAttribute("class"),"active");
      assert.match(await panel.locator(".magic-materials").first().innerText(), /逆转录核/);
      await panel.locator(".magic-detail-body .magic-materials img").evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
      await panel.getByRole("button", {name:"降低魔改等级"}).click();
      assert.equal(await input.inputValue(),"10");
      await panel.getByRole("button", {name:"提高魔改等级"}).click();
      assert.equal(await input.inputValue(),"11");
    }
    await page.keyboard.press("Escape");
    await page.locator(".detail-modal").waitFor({state:"hidden"});
    assert.equal(await portraits.count(),1);
    await page.locator(".msa-inclusion input").check();
    assert.equal(await portraits.count(),rows.filter(r=>r.magicOrdnance.some(s=>s.skillId===6042)).length);
    await page.locator(".msa-inclusion input").uncheck();
    await find.fill("");
    await options.filter({hasText:"牵制射击"}).click();
    for (const width of mobile ? [320,375,390] : [861,1024,1161,1380]) {
      await page.setViewportSize({width,height:mobile?844:876});
      const overflow = await page.locator(".msa, .msa-info, .msa-levels, .msa-toolbar, .msa-roster, .msa-options").evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
      assert.deepEqual(overflow,[], "overflow at "+width+" "+overflow);
    }
    await page.waitForTimeout(400);
    fs.mkdirSync(path.join(root,"artifacts"),{recursive:true});
    await page.screenshot({path:path.join(root,"artifacts",mobile?"magic-phone.png":"magic-wide.png")});
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log("Validated",expected.size,"skill rosters, square portraits, filters, levels, desktop and touch detail navigation.");
} finally { await browser.close(); }
