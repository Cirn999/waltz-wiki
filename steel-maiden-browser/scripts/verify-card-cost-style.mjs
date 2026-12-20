import fs from "node:fs/promises";
import assert from "node:assert/strict";
import sharp from "sharp";
import { cardCostCanvas, cardCostFrames, cardCostGroups, cardRankBox, cardCostStyle, cardRarityLeft } from "../app/cardAtlasCost.ts";

const manifest = JSON.parse(await fs.readFile(new URL("../public/art/card-atlas/rank/manifest.json", import.meta.url), "utf8"));
const { rows } = JSON.parse(await fs.readFile(new URL("../public/data/maidens.json", import.meta.url), "utf8"));
assert.equal(cardCostGroups.length, 13);
assert.deepEqual([...new Set(rows.map(row => row.magicCostGroup))].sort(), [...cardCostGroups].sort());
for (const invalid of ["", "N0", "N7", "N1+", "N2-", "N3-", "N4++", "N5−", "bad"]) assert.equal(cardCostStyle(invalid), null);
assert.deepEqual(Object.keys(manifest.ranks), [...cardCostGroups]);
const files = new Set(Object.values(cardCostFrames).map(frame => frame.image));
for (const label of cardCostGroups) {
  const cost = cardCostStyle(label);
  const tier = Number(label[1]);
  assert.equal(cost.metal, tier <= 2 ? "copper" : tier <= 4 ? "silver" : "gold");
  const suffix = label.endsWith("-") ? "-minus" : label.endsWith("+") ? "-plus" : "";
  assert.equal(cost.image, `/art/card-atlas/rank/n${tier}${suffix}.webp`);
  assert.ok(!files.has(cost.image));
  files.add(cost.image);
  const box = cardRankBox(cost.metal);
  assert.ok(box.left > cardCostCanvas.width * .675, "Rank overlaps vehicle name");
  assert.ok(box.top > cardCostCanvas.height * .765, "Rank overlaps vertical name");
  assert.ok(box.left + box.size <= cardCostCanvas.width && box.top + box.size <= cardCostCanvas.height);
}
for (const metal of ["copper", "silver", "gold"]) for (const [icon, bounds] of Object.entries(manifest.rarities)) {
  const boxW = 1024 * .06, boxH = 1536 * .073, fit = Math.min(boxW / bounds.width, boxH / bounds.height);
  const paintedCenter = cardRarityLeft(metal, icon) / 100 * 1024 + boxW / 2 + (bounds.visibleCenterX - bounds.width / 2) * fit;
  assert.ok(Math.abs(paintedCenter - cardCostFrames[metal].shoulderX) < 1e-8);
}
for (const image of files) {
  const bytes = await fs.readFile(new URL(`../public${image}`, import.meta.url));
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.ok(info.width > 0 && info.height > 0);
  if (image.includes("frame-")) {
    assert.equal(info.width, 1024); assert.equal(info.height, 1536);
    assert.equal(data[(768 * info.width + 512) * 4 + 3], 0, "Artwork window must stay transparent");
  }
  else {
    const {width, height} = info;
    assert.ok(width >= 215 && width <= 231 && height >= 215 && height <= 231, image);
    for (const pos of [0, width-1, (height-1)*width, height*width-1]) assert.equal(data[pos*4+3], 0, image);
    assert.equal(data[(Math.floor(height/2)*width+Math.floor(width/2))*4+3],255);
    // Count bright, full-width metal braids in the lower portion of the patch.
    let bars = 0, inside = false;
    for (let y = Math.floor(height * .57); y < height - 16; y++) {
      let bright = 0;
      for (let x = 25; x < width - 25; x++) {
        const i = (y * width + x) * 4;
        if (data[i] + data[i+1] > 370) bright++;
      }
      if (bright > width * .48 && !inside) { bars++; inside = true; }
      if (bright < width * .1) inside = false;
    }
    assert.equal(bars, image.endsWith("-minus.webp") ? 1 : image.endsWith("-plus.webp") ? 3 : 2, image);
  }
}
console.log({ groups: cardCostGroups.length, rows: rows.length, usedAssets: files.size, centeredRarityCombinations: 9, uniquePatches: true, braidCountsVerified: true });
