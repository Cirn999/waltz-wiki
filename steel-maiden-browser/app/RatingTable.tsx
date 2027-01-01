"use client";

import { useMemo, useRef, useState } from "react";
import { TablePortraitImage, type PortraitMaiden } from "./TablePortrait";
import { ratingSourceUrl, countRatingTable as countTable, normalizeRatingName as normalize } from "./ratingTableData";
import type { RatingMode as Mode } from "./ratingTableData";
import useRatingTable from "./useRatingTable";
import "./rating-table.css";

const roles = ["前排", "输出", "眼车"];
const stars: Record<string, number> = { SS: 7, S: 6, A: 5, B: 4, C: 3, D: 2, E: 1 };

function AliasPicker({ name, selected, maidens, choose }: {
  name: string; selected?: PortraitMaiden; maidens: PortraitMaiden[]; choose: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const needle = normalize(search);
  const results = needle ? maidens.filter(m => normalize(`${m.tank} ${m.person} ${m.id}`).includes(needle)) : [];
  return <section className="rating-alias" aria-label={`匹配 ${name}`}>
    <h4>原站名称「{name}」</h4>
    {selected ? <div className="rating-choice"><TablePortraitImage maiden={selected} />
      <span><b>{selected.tank}</b><small>{selected.person} · #{selected.id}</small></span>
      <button type="button" className="rating-maintenance-close" onClick={() => { setSearch(""); choose(0); }}>重选</button>
    </div> : <>
      <input type="search" aria-label={`为 ${name} 搜索钢舞姬`} value={search} placeholder="输入车名、人名或编号" onChange={e => setSearch(e.target.value)} />
      {needle && !results.length && <p>没有匹配的档案。请更换关键词，或取消同步后更新角色数据。</p>}
      <div className="rating-options">{results.map(m => <button className="rating-choice" type="button" key={m.id} onClick={() => choose(m.id)}>
        <TablePortraitImage maiden={m} /><span><b>{m.tank}</b><small>{m.person} · #{m.id}</small></span>
      </button>)}</div>
    </>}
  </section>;
}

export default function RatingTable({ maidens, onOpenMaiden }: { maidens: PortraitMaiden[]; onOpenMaiden: (id: number) => void }) {
  const members = useMemo(() => new Map(maidens.map((maiden) => [maiden.id, maiden])), [maidens]);
  const { snapshot, syncing, notice, local, sync, draft, choose, cancelDraft } = useRatingTable(maidens);
  const [review, setReview] = useState(false);
  const tables = snapshot.tables;
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [maintenanceKey, setMaintenanceKey] = useState("");
  const entryTaps = useRef<number[]>([]);
  const [mode, setMode] = useState<Mode | "ALL">("PVE");
  const [query, setQuery] = useState("");
  const needle = normalize(query);
  const filtered = useMemo(() => tables.filter((table) => mode === "ALL" || table.mode === mode).map((table) => ({
    ...table, tiers: table.tiers.map((tier) => ({ ...tier, groups: tier.groups.map((group) => group.filter((entry) => {
      const member = members.get(entry.id)!;
      return !needle || normalize(`${member.tank} ${member.person} ${entry.sourceName} ${member.id}`).includes(needle);
    })) })),
  })), [mode, needle, members, tables]);
  const resultCount = filtered.reduce((sum, table) => sum + countTable(table), 0);
  return <div className="rating-archive">
    <div className="rating-content">
      <section className="rating-intro" aria-labelledby="page-title">
        <div><p className="eyebrow">TACTICAL RECOMMENDATIONS / 01</p><h1 id="page-title">钢舞姬<span>评分表</span></h1><p className="intro-description">按作战模式与战场定位，查阅钢舞姬推荐等级。</p></div>
        <div className="rating-source"><span>BWIKI 玩家评分</span><strong>{snapshot.sourceUpdatedAt}</strong><small>原表更新{snapshot.editor ? ` · ${snapshot.editor}` : ""}</small><a href={ratingSourceUrl} target="_blank" rel="noopener noreferrer">查看原始评分表 ↗</a></div>
      </section>
      <p className="rating-notice"><span aria-hidden="true">★</span><span>星级仅代表推荐等级，不作为绝对强度评判标准。</span></p>
      <div className="rating-controls">
        <div className="mode-switch" role="group" aria-label="作战模式">{(["PVE", "PVP", "ALL"] as const).map((value) => <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === "ALL" ? "全部" : value}<small>{value === "PVE" ? "推图" : value === "PVP" ? "对战" : "总览"}</small></button>)}</div>
        <label className="rating-search"><span aria-hidden="true">⌕</span><input type="search" aria-label="搜索钢舞姬" placeholder="搜索车名 / 人名 / 编号" value={query} onChange={(event) => setQuery(event.target.value)} />{query && <button type="button" onClick={() => setQuery("")} aria-label="清空搜索">×</button>}</label>
        <span className="rating-result" role="status">{needle ? "匹配" : "收录"}<b>{resultCount}</b>个排名</span>
      </div>
      {filtered.map((table) => <section className="rating-section" key={table.mode} aria-labelledby={`title-${table.mode}`}>
        <div className="section-heading"><div><span className="section-number">{table.mode === "PVE" ? "01" : "02"}</span><h2 id={`title-${table.mode}`}>{table.mode}<span>{table.mode === "PVE" ? "推图推荐" : "对战推荐"}</span></h2></div><p>{countTable(table)} 个排名<span> / </span>7 个推荐等级</p></div>
        <div className="rating-table-scroll" role="region" aria-label={`${table.mode}评分表，可左右滚动`} tabIndex={0}>
          <table className="rating-table"><caption className="sr-only">{table.mode} 钢舞姬评分表，按推荐等级、前排、输出、眼车分类</caption><colgroup><col className="role-front" /><col className="role-damage" /><col className="role-scout" /></colgroup><thead><tr>{roles.map((role, index) => <th key={role} scope="col"><span className="role-symbol" aria-hidden="true">{["◇", "✦", "◎"][index]}</span>{role}</th>)}</tr></thead>
            {table.tiers.map((tier) => <tbody key={tier.rank} data-rank={tier.rank}><tr className="tier-heading"><th colSpan={3} scope="colgroup"><div><strong className="rank-letter">{tier.rank}</strong><span className="tier-stars" aria-label={stars[tier.rank] ? `${stars[tier.rank]}星` : undefined}>{"★".repeat(stars[tier.rank] ?? 0)}</span><span className="rank-label">{tier.label}</span><span className="rank-range">{tier.range}</span><small>{tier.groups.flat().length} 个</small></div></th></tr><tr className="tier-members">{tier.groups.map((group, role) => <td key={roles[role]}><div className="rating-member-grid">{group.map((entry) => {
              const member = members.get(entry.id)!;
              return <button key={entry.id} type="button" className="rating-member" onClick={() => onOpenMaiden(entry.id)} aria-label={`查看 ${member.tank} 详情`} title={`${member.tank}\n${member.person}`}><TablePortraitImage maiden={member} /><span className="rating-member-name">{member.tank}</span></button>;
            })}{group.length === 0 && <span className="rating-empty">{needle ? "无匹配角色" : "—"}</span>}</div></td>)}</tr></tbody>)}
          </table>
        </div>
      </section>)}
      {needle && resultCount === 0 && <div className="rating-no-results"><strong>没有找到“{query}”</strong><p>试试车名、人名或角色编号。</p><button type="button" onClick={() => setQuery("")}>清空搜索</button></div>}
      {notice && !maintenanceOpen && <p className="rating-sync-notice" role="status">{notice}</p>}
      <footer className="rating-footer"><p>评分内容来源：<a href={ratingSourceUrl} target="_blank" rel="noopener noreferrer">钢铁华尔兹 BWIKI · 钢舞姬评分表 ↗</a><br />原表贡献者：裏切の二号酱、windows2014、闲鱼绯红</p><p>角色名称与方形头像采用当前游戏档案数据<br /><button type="button" className="rating-maintenance-entry" aria-label="评分表资料日期" onClick={() => {
        const now = Date.now();
        entryTaps.current = [...entryTaps.current.filter((time) => now - time < 4000), now];
        if (entryTaps.current.length >= 5) { entryTaps.current = []; setMaintenanceOpen(true); }
      }}>资料整理：{snapshot.capturedAt}</button></p></footer>
      {maintenanceOpen && <section className="rating-maintenance" aria-label="评分表维护">
        <h3>评分表维护</h3>
        {notice && <p className="rating-sync-notice" role="status">{notice}</p>}
        {window.location.hostname.endsWith(".github.io") ? <>
          <p>GitHub Pages 提供随网站发布的评分。请在宝塔主站维护共享评分。</p>
          <button type="button" onClick={() => setMaintenanceOpen(false)}>收起</button>
        </> : <>
        <p>{local ? "评分和别名保存在当前浏览器。" : "确认后，评分和别名将一起保存到服务器，所有访客重新打开评分表即可读取。"}</p>
        {draft ? <>
          {Array.from(draft.choices, ([name, id]) => <AliasPicker key={name} name={name} selected={members.get(id)} maidens={maidens} choose={id => choose(name, id)} />)}
          <div className="rating-alias-actions">
            <button type="button" disabled={syncing || Array.from(draft.choices.values()).includes(0)} onClick={() => void sync("")}>确认匹配并保存评分</button>
            <button type="button" disabled={syncing} className="rating-maintenance-close" onClick={cancelDraft}>取消同步</button>
          </div>
        </> : <>
        <label className="rating-review"><input type="checkbox" checked={review} disabled={syncing} onChange={e => setReview(e.target.checked)} />同步时复核已保存的手动匹配</label>
        <form onSubmit={(event) => { event.preventDefault(); const key = maintenanceKey; setMaintenanceKey(""); void sync(key, review); }}>
          {!local && <input type="password" aria-label="评分表维护口令" placeholder="输入维护口令" autoComplete="off" required maxLength={256} disabled={syncing} value={maintenanceKey} onChange={(event) => setMaintenanceKey(event.target.value)} />}
          <button type="submit" disabled={syncing}>{syncing ? "正在同步…" : "同步最新评分"}</button>
          <button type="button" className="rating-maintenance-close" disabled={syncing} onClick={() => { setMaintenanceOpen(false); setMaintenanceKey(""); }}>收起</button>
        </form>
        </>}
        </>}
      </section>}
    </div>
  </div>;
}
