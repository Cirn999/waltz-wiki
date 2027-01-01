import bundled from "./ratingTableSeed.json";
import aliases from "./ratingTableAliases.json";

export type RatingMode = "PVE" | "PVP";
export type RatingEntry = { id: number; sourceName: string };
export type RatingAlias = { name: string; id: number };
export type RatingTier = { rank: string; label: string; range: string; groups: RatingEntry[][] };
export type RatingTable = { mode: RatingMode; tiers: RatingTier[] };
export type RatingSnapshot = {
  schemaVersion: number; revision: number; sourceUpdatedAt: string; capturedAt: string;
  editor: string; tables: RatingTable[]; syncedAt?: string; aliases?: RatingAlias[];
};
export type RatingMaiden = { id: number; tank: string; person: string };
export type RatingWire = {
  schemaVersion: number; revision: number; sourceUpdatedAt: string; capturedAt: string;
  editor: string; html: string; aliases?: RatingAlias[];
};
export const ratingSourceUrl = "https://wiki.biligame.com/metalwaltz/钢舞姬评分表";
export const ratingTableSeed = bundled as RatingSnapshot;
export const ratingCacheKey = "steel-maiden:rating-table:v1";
const requiredRanks = ["SS", "S", "A", "B", "C", "D", "E"];
const aliasIds: Record<string, number> = aliases;
export const normalizeRatingName = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[\s\-·.()/\u200b-\u200d\ufeff]/g, "");
export const countRatingTable = (table: RatingTable) => table.tiers.reduce((sum, tier) => sum + tier.groups.flat().length, 0);

export function validateRatingSnapshot(value: unknown, maidens: readonly RatingMaiden[]): value is RatingSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as RatingSnapshot;
  if (candidate.schemaVersion !== 1 || !Number.isSafeInteger(candidate.revision) || candidate.revision <= 0
    || typeof candidate.sourceUpdatedAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(candidate.sourceUpdatedAt)
    || typeof candidate.capturedAt !== "string" || typeof candidate.editor !== "string"
    || candidate.editor.length > 100 || candidate.syncedAt !== undefined && !Number.isFinite(Date.parse(candidate.syncedAt))
    || !Array.isArray(candidate.tables) || candidate.tables.length !== 2) return false;
  const ids = new Set(maidens.map((member) => member.id));
  const modes = new Set<string>();
  for (const table of candidate.tables) {
    if (!table || !["PVE", "PVP"].includes(table.mode) || modes.has(table.mode) || !Array.isArray(table.tiers) || table.tiers.length > 20) return false;
    modes.add(table.mode);
    const ranks = new Set<string>();
    const seen = new Set<number>();
    for (const tier of table.tiers) {
      if (!tier || typeof tier.rank !== "string" || !/^[A-Za-z0-9]{1,12}$/.test(tier.rank) || ranks.has(tier.rank)
        || typeof tier.label !== "string" || tier.label.length > 100 || typeof tier.range !== "string" || tier.range.length > 40
        || !Array.isArray(tier.groups) || tier.groups.length !== 3) return false;
      ranks.add(tier.rank);
      for (const group of tier.groups) {
        if (!Array.isArray(group) || group.length > 1000) return false;
        for (const entry of group) {
          if (!entry || !Number.isInteger(entry.id) || !ids.has(entry.id) || seen.has(entry.id)
            || typeof entry.sourceName !== "string" || entry.sourceName.length > 200) return false;
          seen.add(entry.id);
        }
      }
    }
    if (!requiredRanks.every((rank) => ranks.has(rank)) || !seen.size) return false;
  }
  return true;
}

function defaultId(name: string, maidens: readonly RatingMaiden[]) {
  const explicit = Object.hasOwn(aliasIds, name) ? aliasIds[name] : undefined;
  const normalized = normalizeRatingName(name);
  const matches = explicit ? maidens.filter((member) => member.id === explicit)
    : maidens.filter((member) => normalizeRatingName(member.tank) === normalized || normalizeRatingName(member.person) === normalized);
  return matches.length === 1 ? matches[0].id : undefined;
}

export function resolveRatingName(name: string, maidens: readonly RatingMaiden[]): number {
  const id = defaultId(name, maidens);
  if (!id) throw new Error(`无法匹配角色“${name}”，请在评分表维护中指定对应钢舞姬。`);
  return id;
}

// Parse inert markup only. Never insert third-party HTML, scripts or images into the page.
export function prepareRating(value: unknown, maidens: readonly RatingMaiden[]) {
  if (!value || typeof value !== "object") throw new Error("评分数据格式无效。");
  const wire = value as RatingWire;
  if (wire.schemaVersion !== 1 || typeof wire.html !== "string" || wire.html.length > 2_000_000 || typeof wire.editor !== "string") throw new Error("评分数据格式无效。");
  const inertHtml = wire.html.replace(/\s(?:src|srcset|poster)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  const document = new DOMParser().parseFromString(inertHtml, "text/html");
  const tables: RatingTable[] = [];
  const ids = new Set(maidens.map(m => m.id));
  const saved = new Map<string, number>();
  if (wire.aliases !== undefined) {
    if (!Array.isArray(wire.aliases)) throw new Error("别名列表格式无效。");
    for (const entry of wire.aliases) {
      if (!entry || typeof entry.name !== "string" || !entry.name || entry.name.length > 200 ||
          !Number.isSafeInteger(entry.id) || saved.has(entry.name)) throw new Error("评分别名格式无效。");
      if (ids.has(entry.id)) saved.set(entry.name, entry.id);
    }
  }
  const choices = new Map<string, number>();
  for (const source of document.querySelectorAll("table")) {
    const firstText = source.rows[0]?.textContent?.replace(/\s/g, "") ?? "";
    const mode: RatingMode | undefined = firstText.includes("PVE部分") ? "PVE" : firstText.includes("PVP部分") ? "PVP" : undefined;
    if (!mode) continue;
    const headings = Array.from(source.rows[1]?.cells ?? []).map((cell) => cell.textContent?.trim());
    if (headings.join() !== "前排,输出,眼车") throw new Error("原站表格栏目已变化，已保留当前评分。");
    const tiers: RatingTier[] = [];
    let waiting: RatingTier | undefined;
    for (const row of Array.from(source.rows).slice(2)) {
      const text = row.textContent?.trim() ?? "";
      const rank = text.match(/[【〖]([A-Za-z0-9]+)[】〗]\s*Rank[：:]\s*(.*?)\s*[（(]([^）)]+)[）)]/);
      if (rank) {
        if (waiting) throw new Error("原站评分缺少角色行。");
        waiting = { rank: rank[1], label: rank[2], range: rank[3], groups: [] };
        continue;
      }
      if (!waiting) {
        if (row.querySelector("img")) throw new Error("原站出现未识别的评分分档。");
        continue;
      }
      if (row.cells.length > 3) throw new Error("原站评分栏目已变化。");
      waiting.groups = Array.from(row.cells).map((cell) => Array.from(cell.querySelectorAll("a")).filter((link) => link.querySelector("img")).map((link) => {
        const alt = link.querySelector("img")?.getAttribute("alt") ?? "";
        let name = alt.replace(/正面照\.(?:png|jpe?g|webp)$/i, "");
        if (alt.startsWith("link=")) {
          name = decodeURIComponent(alt.slice(5).split("/").pop() ?? "").replaceAll("_", " ");
        }
        if (!name || name.length > 200) throw new Error("原站存在无法识别的角色头像。");
        const id = defaultId(name, maidens);
        if (!id) choices.set(name, saved.get(name) ?? 0);
        return { id: id ?? 0, sourceName: name };
      }));
      while (waiting.groups.length < 3) waiting.groups.push([]);
      tiers.push(waiting);
      waiting = undefined;
    }
    if (waiting) throw new Error("原站评分缺少角色行。");
    tables.push({ mode, tiers });
  }
  const result: RatingSnapshot = {
    schemaVersion: 1, revision: wire.revision, sourceUpdatedAt: wire.sourceUpdatedAt,
    capturedAt: wire.capturedAt, editor: /^\d+$/.test(wire.editor) ? "" : wire.editor, tables,
  };
  return { result, saved, choices };
}

export type RatingDraft = ReturnType<typeof prepareRating>;

export function finishRating(draft: RatingDraft, maidens: readonly RatingMaiden[]): RatingSnapshot {
  const { result, saved, choices } = draft;
  const aliases = new Map(saved);
  for (const [name, id] of choices) {
    if (!id || !maidens.some(m => m.id === id)) throw new Error(`无法匹配角色“${name}”，请在评分表维护中指定对应钢舞姬。`);
    aliases.set(name, id);
  }
  const tables = result.tables.map(table => {
    const seen = new Map<number, string>();
    const tiers = table.tiers.map(tier => ({ ...tier, groups: tier.groups.map(group => group.map(entry => {
      const id = entry.id || choices.get(entry.sourceName)!;
      if (seen.has(id)) throw new Error(`${table.mode} 中的“${seen.get(id)}”和“${entry.sourceName}”对应同一位钢舞姬，请检查选择。`);
      seen.set(id, entry.sourceName);
      return { ...entry, id };
    })) }));
    return { ...table, tiers };
  });
  const snapshot = { ...result, tables, aliases: Array.from(aliases, ([name, id]) => ({ name, id })) };
  if (!validateRatingSnapshot(snapshot, maidens)) throw new Error("评分表结构或角色校验未通过。");
  return snapshot;
}

export function parseRatingWire(value: unknown, maidens: readonly RatingMaiden[]) {
  return finishRating(prepareRating(value, maidens), maidens);
}

export async function fetchLatestRatingWire(signal?: AbortSignal): Promise<RatingWire> {
  const endpoint = "https://wiki.biligame.com/metalwaltz/api.php";
  type WikiResponse = {
    parse?: { revid?: number; text?: string };
    query?: { pages?: { revisions?: { timestamp?: string; user?: string }[] }[] };
  };
  const read = async (params: Record<string, string>) => {
    const response = await fetch(`${endpoint}?${new URLSearchParams({ ...params, format: "json", formatversion: "2", origin: "*" })}`, { signal, credentials: "omit", cache: "no-store" });
    if (!response.ok) throw new Error(`原站请求失败（${response.status}）。`);
    return await response.json() as WikiResponse;
  };
  const parsed = await read({ action: "parse", page: "钢舞姬评分表", prop: "text|revid" });
  if (typeof parsed.parse?.revid !== "number" || !Number.isSafeInteger(parsed.parse.revid) || typeof parsed.parse.text !== "string") throw new Error("未能读取原站评分表。");
  const metadata = await read({ action: "query", prop: "revisions", revids: String(parsed.parse.revid), rvprop: "timestamp|user" });
  const revision = metadata.query?.pages?.[0]?.revisions?.[0];
  if (typeof revision?.timestamp !== "string" || !Number.isFinite(Date.parse(revision.timestamp)) || typeof revision.user !== "string") throw new Error("未能核对原站版本。");
  return {
    schemaVersion: 1, revision: parsed.parse.revid, html: parsed.parse.text, editor: revision.user,
    sourceUpdatedAt: new Date(Date.parse(revision.timestamp) + 8 * 3600_000).toISOString().slice(0, 10),
    capturedAt: new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10),
  };
}
