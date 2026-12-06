"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLatestRatingWire, parseRatingWire, ratingCacheKey, ratingTableSeed, validateRatingSnapshot, type RatingMaiden, type RatingSnapshot } from "./ratingTableData";

export function isLocalRatingHost(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(hostname);
}

export default function useRatingTable(maidens: readonly RatingMaiden[]) {
  const [snapshot, setSnapshot] = useState<RatingSnapshot>(ratingTableSeed);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [local, setLocal] = useState(false);
  const active = useRef<AbortController | null>(null);
  const current = useRef(snapshot);
  const replace = useCallback((next: RatingSnapshot) => {
    if (next.revision < current.current.revision) throw new Error("收到的版本早于当前评分，已保留当前版本。");
    current.current = next;
    setSnapshot(next);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const load = async () => {
      const isLocal = isLocalRatingHost(window.location.hostname);
      setLocal(isLocal);
      if (isLocal) {
        try {
          const stored: unknown = JSON.parse(window.localStorage.getItem(ratingCacheKey) ?? "null");
          if (validateRatingSnapshot(stored, maidens) && stored.revision >= current.current.revision && mounted) replace(stored);
        } catch { /* A blocked or invalid cache must not hide the bundled table. */ }
        return;
      }
      // Visitors only read the shared static JSON. No visitor request triggers a source sync.
      try {
        const url = new URL("./data/rating-table-live.json", document.baseURI);
        url.searchParams.set("checked", String(Date.now()));
        const response = await fetch(url, { cache: "no-store", credentials: "omit", signal: controller.signal });
        if (response.status === 404) return;
        if (!response.ok) throw new Error("暂时无法读取服务器评分，正在显示内置版本。");
        const next = parseRatingWire(await response.json(), maidens);
        if (mounted && next.revision >= current.current.revision) replace(next);
      } catch (error) {
        if (mounted && !controller.signal.aborted) setNotice(error instanceof Error ? error.message : "暂时无法读取服务器评分。");
      }
    };
    void load();
    return () => { mounted = false; controller.abort(); active.current?.abort(); };
  }, [maidens, replace]);

  const sync = useCallback(async (key: string) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 60_000);
    setSyncing(true);
    setNotice("正在读取原站最新评分…");
    try {
      const isLocal = isLocalRatingHost(window.location.hostname);
      const requestServer = async (action: "prepare" | "commit", revision?: number) => {
        const response = await fetch(new URL("./rating-sync.php", document.baseURI), {
          method: "POST", credentials: "omit", cache: "no-store", signal: controller.signal,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, key, revision }),
        });
        if (response.status === 404) throw new Error("尚未安装宝塔同步接口，请按部署说明放置 rating-sync.php 并启用 PHP。");
        const result = await response.json().catch(() => null) as { ok?: unknown; message?: unknown; wire?: unknown } | null;
        if (!response.ok || !result?.ok) throw new Error(typeof result?.message === "string" ? result.message : `服务器同步失败（${response.status}）。`);
        return result.wire;
      };
      const wire = isLocal ? await fetchLatestRatingWire(controller.signal) : await requestServer("prepare");
      let next = parseRatingWire(wire, maidens);
      if (next.revision < current.current.revision) throw new Error("原站返回了较旧版本，已保留当前评分。");
      const unchanged = next.revision === current.current.revision;
      if (!isLocal) {
        setNotice("角色映射已通过，正在保存全站评分…");
        next = parseRatingWire(await requestServer("commit", next.revision), maidens);
      }
      next.syncedAt = new Date().toISOString();
      let saved = true;
      if (isLocal) {
        try { window.localStorage.setItem(ratingCacheKey, JSON.stringify(next)); } catch { saved = false; }
      }
      replace(next);
      setNotice(isLocal
        ? `${unchanged ? "已是最新评分" : "评分已更新"}，${saved ? "已保存在本机浏览器" : "当前浏览器无法保存，刷新后将恢复内置版本"}。`
        : `${unchanged ? "已核对最新评分" : "评分已更新"}，已保存到服务器，访客重新打开评分表即可读取新版。`);
    } catch (error) {
      setNotice(controller.signal.aborted ? "同步超时或已取消，当前评分保留。"
        : error instanceof TypeError ? "同步失败，请检查网络或宝塔 PHP 配置。当前评分保留。"
          : `${error instanceof Error ? error.message : "同步失败。"} 当前评分保留。`);
    } finally {
      window.clearTimeout(timeout);
      if (active.current === controller) active.current = null;
      setSyncing(false);
    }
  }, [maidens, replace]);
  return { snapshot, syncing, notice, local, sync };
}
