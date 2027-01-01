import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const output = path.join(root, ".cache/rating-table-verify.mjs");
await fs.mkdir(path.dirname(output), { recursive: true });
await build({ entryPoints: [path.join(root, "app/ratingTableData.ts")], outfile: output, bundle: true, platform: "node", format: "esm", target: "node22" });
const { ratingTableSeed: seed, validateRatingSnapshot, resolveRatingName } = await import(pathToFileURL(output));
const archive = JSON.parse(await fs.readFile(path.join(root, "public/data/maidens.json"), "utf8"));
const portraits = JSON.parse(await fs.readFile(path.join(root, "public/data/table-portraits.json"), "utf8"));
const original = JSON.parse(await fs.readFile(path.join(root, "scripts/fixtures/rating-table-source.json"), "utf8"));
assert.ok(validateRatingSnapshot(seed, archive.rows));
const unique = new Set();
for (const table of seed.tables) {
  const sourceTable = original.tables.find((item) => item.mode === table.mode);
  assert.deepEqual(table.tiers.map((tier) => [tier.rank, tier.label, tier.range]), sourceTable.tiers.map((tier) => [tier.rank, tier.label, tier.range]));
  for (const [index, tier] of table.tiers.entries()) {
    const expected = sourceTable.tiers[index].groups.map((group) => group.map((entry) => resolveRatingName(entry.name, archive.rows)));
    while (expected.length < 3) expected.push([]);
    assert.deepEqual(tier.groups.map((group) => group.map((entry) => entry.id)), expected, `${table.mode}/${tier.rank}: retain role and source order`);
    for (const entry of tier.groups.flat()) {
      unique.add(entry.id);
      const member = archive.rows.find((row) => row.id === entry.id);
      assert.ok(member, `Existing detail record: ${entry.id}`);
      assert.ok(portraits.rows[entry.id], `Square portrait: ${entry.id}`);
      await fs.access(path.join(root, "public", portraits.rows[entry.id]));
    }
  }
}
assert.deepEqual(seed.tables.map((table) => table.tiers.flatMap((tier) => tier.groups.flat()).length), [118, 84]);
assert.equal(unique.size, 144);
assert.equal(resolveRatingName("鼠式", archive.rows), 7491);
assert.equal(resolveRatingName("鼠式II型", archive.rows), 9812);
assert.equal(resolveRatingName("M47 ARLT", archive.rows), 9813);
assert.equal(resolveRatingName("IS-7", archive.rows), 6761);
assert.equal(archive.rows.find((row) => row.id === 6761).tank, "718工程");
assert.equal(resolveRatingName("兰森", archive.rows), 7721);
assert.equal(resolveRatingName("普希", archive.rows), 9993);
assert.equal(resolveRatingName("普希（圣诞装）", archive.rows), 8431);
assert.throws(() => resolveRatingName("原站新增但档案未收录的角色", archive.rows), /无法匹配/);

const corruptions = [
  (data) => { data.tables[0].tiers[0].groups[0][0].id = -1; },
  (data) => { data.tables[0].tiers[0].groups[0].push(data.tables[0].tiers[0].groups[0][0]); },
  (data) => { data.tables[0].tiers.pop(); },
  (data) => { data.tables[1].mode = "PVE"; },
  (data) => { data.tables[0].tiers[0].groups.pop(); },
  (data) => { data.revision = 0; },
];
for (const corrupt of corruptions) {
  const candidate = structuredClone(seed);
  corrupt(candidate);
  assert.equal(validateRatingSnapshot(candidate, archive.rows), false);
}
console.log("Rating data verified: 202 placements, 144 detail IDs, original role/order, game names, portrait coverage and invalid-sync rejection.");
