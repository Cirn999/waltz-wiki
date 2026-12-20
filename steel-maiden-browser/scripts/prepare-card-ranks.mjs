// Export the approved raster sheet as individual transparent patches.
// All decoration (including stars and bars) comes from the approved artwork.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const atlas = path.join(root, "public/art/card-atlas");
const old = path.join(atlas, "cost-style");
const out = path.join(atlas, "rank");
const web = "/art/card-atlas/rank/";
const source = process.argv[2] ?? path.resolve(root, "../outputs/card-rank-directions/shoulder-boards/N1-N6-frame-metals.png");
const sheet = await fs.readFile(source);
const digest = createHash("sha256").update(sheet).digest("hex");
assert.equal(digest, "b4608efab8c8c249cdf18bd775e5df54ddb9e5a54cff2f6a35f32faa5d51f28f", "Wrong artwork for these crop coordinates");
const original = JSON.parse(await fs.readFile(path.join(old, "manifest.json"), "utf8"));
const manifest = { canvas: original.canvas, frames: {}, ranks: {}, rarities: original.rarities, sourceSha256: digest };
await fs.mkdir(out, { recursive: true });

// Reuse the original name strip up to the right rail instead of the circular medal.
// Only substitute pixels within the former medal mount. Keep corner bolts intact.
for (const [metal, rail, bottom] of [["copper", 965, 1468], ["silver", 960, 1459], ["gold", 965, 1459]]) {
  const {data, info} = await sharp(path.join(old, "frame-" + metal + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 1024);
  assert.equal(info.height, 1536);
  for (let y = 1150; y < bottom; y++) {
    const end = y < bottom - 24 ? rail : rail - (y - bottom + 25);
    const offset = (y * info.width + 688) * 4;
    const strip = offset - 300 * 4;
    data.copy(data, offset, strip, strip + (end - 688) * 4);
    // The old round bracket also cuts into the right rail between the bolts.
    if (y >= 1227 && y < bottom - 24) {
      const side = (y * info.width + rail) * 4;
      const sample = side - 410 * info.width * 4;
      data.copy(data, side, sample, sample + (info.width - rail) * 4);
    }
  }
  const name = "frame-" + metal + ".webp";
  await sharp(data, {raw:info}).webp({lossless:true}).toFile(path.join(out, name));
  manifest.frames[metal] = {image:web + name, shoulderX:original.frames[metal].shoulderX, right:rail, bottom};
}

// Flood only the exterior up to the dark edge thread. This preserves specular
// highlights on the piping and keeps the neutral sheet and captions out.
async function exportPatch(label, cx, cy) {
  const size = 246;
  const {data, info} = await sharp(sheet).extract({left:cx-size/2, top:cy-size/2, width:size, height:size})
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const queue = [0];
  for (let head = 0; head < queue.length; head++) {
    const pos = queue[head], i = 4 * pos;
    if (!data[i+3]) continue;
    const tone = (data[i] + 2 * data[i+1] + data[i+2]) / 4;
    if (tone < 67) continue;
    data[i+3] = 0;
    if (pos % size > 0) queue.push(pos-1);
    if (pos % size < size-1) queue.push(pos+1);
    if (pos >= size) queue.push(pos-size);
    if (pos < size*(size-1)) queue.push(pos+size);
  }
  assert.equal(data[(size/2*size+size/2)*4+3],255, label);
  const name = label.toLowerCase().replace("+","-plus").replace(/-$/, "-minus") + ".webp";
  const patch = await sharp(data, {raw:info}).trim({threshold:1}).webp({lossless:true})
    .toFile(path.join(out,name));
  assert.ok([patch.width,patch.height].every(v => v >= 215 && v <= 231), label + " contour " + patch.width + "x" + patch.height);
  manifest.ranks[label] = web + name;
}

for (const [i, label] of ["N1", "N2", "N3", "N3+"].entries())
  await exportPatch(label, [178,451,725,998][i], 176);
for (const tier of [4,5,6])
  for (const [i, suffix] of ["-", "", "+"].entries())
    await exportPatch("N" + tier + suffix, [309,588,867][i], [496,807,1118][tier-4]);

await fs.writeFile(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("Prepared", Object.keys(manifest.frames).length, "frames and", Object.keys(manifest.ranks).length, "rank patches");
