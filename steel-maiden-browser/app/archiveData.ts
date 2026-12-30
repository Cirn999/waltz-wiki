import portraits from "../public/data/table-portraits.json" with { type: "json" };

declare const __ARCHIVE_VERSION__: string;
const version = typeof __ARCHIVE_VERSION__ === "string" ? __ARCHIVE_VERSION__ : "dev";

// Keep Pages' /data/ URL rebasing at the call sites. Live ratings have their own freshness policy.
export function fetchArchiveData(path: string, signal?: AbortSignal, reload = false) {
  const query = new URLSearchParams({ v: version });
  if (reload) query.set("retry", String(Date.now()));
  return fetch(`${path}?${query}`, { signal, cache: reload ? "reload" : "no-cache" });
}

// The portrait index is bundled with the application, independent of HTTP caches.
const roster = Object.keys(portraits.rows);
export async function readRosterData<T>(
  read: (reload: boolean) => Promise<T>,
  index: (data: T) => Record<string, unknown>,
  label: string,
  refresh = false,
): Promise<T> {
  for (const reload of refresh ? [true] : [false, true]) {
    const data = await read(reload);
    const records = index(data);
    if (Object.keys(records).length === roster.length && roster.every(id => records[id] != null)) return data;
  }
  throw new Error(`${label}与角色目录版本不一致，请重新加载页面后重试`);
}
