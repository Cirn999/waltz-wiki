"use client";
/* eslint-disable @next/next/no-img-element -- Original locally exported game sprites. */
import { fetchArchiveData } from "./archiveData.ts";
import { useEffect, useMemo, useState } from "react";
import ItemExchangeDialog, { type ExchangeMaiden, type ItemExchange } from "./ItemExchangeDialog";
import "./items.css";
import CollectionHandbook from "./CollectionHandbook";
import type { Collections } from "./itemCollections";

type Reward = { key: string; name: string; image: string; amount: number; equipmentLevel?: number };
type MaterialTarget = { name: string; amounts: number[]; limited?: boolean };
type Item = { id: number; name: string; image: string; category: number; kind: string; description: string; uses: string[]; materialUses?: Record<string, MaterialTarget[]>; fixedRewards: Reward[]; possibleRewards: Reward[]; sale?: { quantity: number; rewards: Reward[]; conditions: string[] } | null; exchangeIds: number[] };
type Catalog = { schemaVersion: number; collections?: Collections; items: Item[]; exchanges: ItemExchange[] };

function Rewards({ rows }: { rows: Reward[] }) {
  return <div className="item-rewards">{rows.map((r, i) => <span key={`${r.key}:${i}`} title={r.name}>{r.image && <img src={r.image} alt="" loading="lazy" />}<span>{r.name}{r.equipmentLevel && <b> S{r.equipmentLevel}</b>} <strong>×{r.amount.toLocaleString("zh-CN")}</strong></span></span>)}</div>;
}

function MaterialList({ action, targets, matches }: { action: string; targets: MaterialTarget[]; matches: MaterialTarget[] }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const visible = open ? targets.filter(t => t.name.toLowerCase().includes(filter.trim().toLowerCase())) : matches.slice(0, 3);
  const list = <ul>{visible.map(t => <li key={t.name}>
    <span>{t.name}{t.limited && <small>限时</small>}</span>
    <strong>{t.amounts.map(n => n.toLocaleString("zh-CN")).join(" 或 ")} 个</strong>
  </li>)}</ul>;
  return <div className="item-material">
    {!open && matches.length > 0 && list}
    <details onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>{action}用量 · {targets.length} {action === "研发" ? "位钢舞姬" : "项"}</summary>
      {open && <>
        <input type="search" aria-label={`筛选${action}目标`} placeholder={action === "研发" ? "输入车名筛选…" : "输入科技名称筛选…"} value={filter} onChange={e => setFilter(e.target.value)} />
        {targets.some(t => t.amounts.length > 1) && <p>不同方案的用量不累加。</p>}
        {visible.length ? list : <p>未找到匹配的名称</p>}
      </>}
    </details>
  </div>;
}

function matchItem(item: Item, words: string[]) {
  const text = [item.name, String(item.id), item.description, ...item.uses, ...item.fixedRewards.map(v => v.name),
    ...item.possibleRewards.map(v => v.name), ...(item.sale?.rewards.map(v => v.name) ?? []), ...(item.sale?.conditions ?? [])].join(" ").toLowerCase();
  const extra = words.filter(w => !text.includes(w));
  const groups = Object.entries(item.materialUses ?? {}).filter(([, targets]) => targets.length > 1).map(([action, targets]) => {
    const byName = extra.filter(w => !action.includes(w));
    const matches = byName.length ? targets.filter(t => byName.every(w => t.name.toLowerCase().includes(w))) : [];
    return { action, targets, matches, found: !byName.length || matches.length > 0 };
  });
  return { item, groups, found: !extra.length || groups.some(g => g.found) };
}

export default function ItemArchive({ maidens, onOpenMaiden }: { maidens: ExchangeMaiden[]; onOpenMaiden: (id: number) => void }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(0);
  const [chapter, setChapter] = useState("");
  const inCollection = category === -1;
  const [kind, setKind] = useState("");
  const [limit, setLimit] = useState(36);
  const [exchangeItem, setExchangeItem] = useState<Item | null>(null);
  const exchangeMap = useMemo(() => new Map((catalog?.exchanges ?? []).map((e) => [e.id, e])), [catalog]);
  useEffect(() => {
    const controller = new AbortController();
    fetchArchiveData("/data/item-catalog.json", controller.signal).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as Catalog;
      if (data.schemaVersion !== 1 || !Array.isArray(data.items)) throw new Error("道具数据格式不正确");
      setCatalog(data);
    }).catch((e: Error) => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [attempt]);
  const rows = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const results = (catalog?.items ?? []).filter(r => (!category || r.category === category) &&
      (!kind || r.kind === kind || (kind === "研发材料" && r.materialUses?.研发) ||
        (kind === "科技材料" && (r.materialUses?.解锁科技 || r.materialUses?.升级科技))))
      .map(r => matchItem(r, words)).filter(row => row.found);
    // Other ingredients can mention the requested item in their exchange notes.
    const name = words.join(" ");
    if (name) results.sort((a, b) => Number(b.item.name.toLowerCase() === name) - Number(a.item.name.toLowerCase() === name));
    return results;
  }, [catalog, category, kind, query]);
  const reset = () => { setQuery(""); setChapter(""); if (!inCollection) setCategory(0); setKind(""); setLimit(36); };
  if (error) return <section className="item-archive" role="alert"><h1>道具加载失败</h1><p>{error}</p><button onClick={() => { setError(""); setAttempt((n) => n + 1); }}>重试加载</button></section>;
  if (!catalog) return <section className="item-archive" role="status">正在装载道具档案…</section>;
  const collections = catalog.collections;
  const chapters = new Map(collections?.boxes.flatMap(box => box.sources.map(s => [s.code, s.name] as const)));
  const openCollection = (id?: number) => {
    setQuery(id && id !== collections?.factorId ? String(id) : "");
    setCategory(-1); setChapter(""); setKind("");
    document.querySelector(".item-archive")?.scrollIntoView({ block: "start" });
  };
  return <section className="item-archive" aria-label="道具手册">
    <header className="item-heading"><div><small>ITEM ARCHIVE</small><h1>道具 <span>{catalog.items.length} 种</span></h1><p>原版仓库的资材与活动道具 · 包含历史活动记录，不代表当前开放。</p></div></header>
    <div className="item-controls">
      <div role="group" aria-label="道具分类" className="item-tabs">{[[0, "全部"], [82, "资材"], [99, "活动道具"]].map(([id, name]) => <button key={id} aria-pressed={category === id} onClick={() => { if (inCollection) reset(); setCategory(Number(id)); setLimit(36); }}>{name}<span>{catalog.items.filter((r) => !id || r.category === id).length}</span></button>)}
        {collections && <button className="collection-tab" aria-pressed={inCollection} onClick={() => openCollection()}>宝箱与藏品</button>}
      </div>
      <label className="item-search"><span className="sr-only">搜索道具</span><input type="search" aria-label="搜索道具" placeholder={inCollection ? "搜索宝箱、藏品、编号或章节…" : "搜索道具、车名、科技、用途或奖励…"} value={query} onChange={(e) => { setQuery(e.target.value); setLimit(36); }} /></label>
      {inCollection ? <select aria-label="筛选掉落章节" value={chapter} onChange={e => setChapter(e.target.value)}>
        <option value="">全部章节</option>{[...chapters].map(([code, name]) => <option value={code} key={code}>{code} {name}</option>)}
      </select> : <select aria-label="筛选道具用途" value={kind} onChange={(e) => { setKind(e.target.value); setLimit(36); }}><option value="">全部用途</option>{[...new Set(["研发材料", "科技材料", ...catalog.items.map((r) => r.kind)])].map((k) => <option key={k}>{k}</option>)}</select>}
      <button onClick={reset}>重置筛选</button>
    </div>
    {inCollection && collections ? <CollectionHandbook data={collections} items={catalog.items} query={query} chapter={chapter} onReset={reset} /> : <>
    <div className="item-results" role="status">找到 <b>{rows.length}</b> 种道具
      {rows.some(r => r.groups.some(g => g.action === "研发" && g.matches.length)) && " · 研发材料可能来自不同方案，请按对应配方准备。"}
    </div>
    <div className="item-grid">{rows.slice(0, limit).map(({item: r, groups}) => <article key={r.id} className="item-card" data-item-id={r.id}>
      <header><div className="item-icon">{r.image ? <img src={r.image} alt={r.name} loading="lazy" /> : <small title="原版配置使用透明占位图 tm-001">原版无图</small>}</div><div><h2>{r.name}</h2><p>{r.category === 82 ? "资材" : "活动道具"} · {r.kind}</p><small>#{r.id}</small></div></header>
      <div className="item-card-body" tabIndex={0} role="region" aria-label={`${r.name}的用途与奖励`}>
      <div className="item-purpose"><h3>用途</h3>
        {groups.map(g => <MaterialList key={g.action + query} action={g.action} targets={g.targets} matches={g.matches} />)}
        {r.uses.map(u => u.length > 180 ? <details key={u}><summary>查看完整兑换用途</summary><p>{u}</p></details> : <p key={u}>{u}</p>)}</div>
      {r.fixedRewards.length > 0 && <section><h3>使用后获得</h3><Rewards rows={r.fixedRewards} /></section>}
      {r.possibleRewards.length > 0 && <details className="item-random"><summary>随机／条件奖励池 · {r.possibleRewards.length} 项</summary><p>以下为可能结果，不是全部必得；实际结果还受原版奖池及已获得记录等条件影响。</p><Rewards rows={r.possibleRewards} /></details>}
      {r.sale && <section className="item-sale" aria-label="出售所得"><h3>出售{r.sale.quantity}个可获得</h3><Rewards rows={r.sale.rewards} />{r.sale.conditions.map((c) => <p key={c}>出售条件：{c}</p>)}</section>}
      {r.description && !r.uses.includes(r.description) && <details className="item-description"><summary>游戏原文说明</summary><p>{r.description}</p></details>}
      </div>
      {collections && (r.id === collections.factorId || r.kind === "宝箱" || r.kind === "藏品") &&
        <button className="item-exchange-trigger" onClick={() => openCollection(r.id)}>查看宝箱与藏品 · 回复计算</button>}
      {r.exchangeIds?.length > 0 && <button type="button" className="item-exchange-trigger" onClick={() => setExchangeItem(r)}>查看兑换 <span>{r.exchangeIds.length} 项</span><span aria-hidden="true">↗</span></button>}
    </article>)}</div>
    {!rows.length && <div className="item-empty"><p>没有找到符合条件的道具</p><button onClick={reset}>重置筛选</button></div>}
    {rows.length > limit && <div className="item-more"><button onClick={() => setLimit((n) => n + 36)}>继续载入（已显示 {Math.min(limit, rows.length)} / {rows.length}）</button><button onClick={() => setLimit(rows.length)}>显示全部</button></div>}
    </>}
    {exchangeItem && <ItemExchangeDialog item={exchangeItem} offers={exchangeItem.exchangeIds.map((id) => exchangeMap.get(id)).filter((e): e is ItemExchange => !!e)} maidens={maidens} onClose={() => setExchangeItem(null)} onOpenMaiden={onOpenMaiden} />}
  </section>;
}
