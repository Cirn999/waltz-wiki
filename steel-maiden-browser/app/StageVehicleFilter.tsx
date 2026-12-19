"use client";
/* eslint-disable @next/next/no-img-element -- client icons */
import { useMemo, useState, type ReactNode } from "react";
import { activeMainFilterCount, type Filters } from "./maidenFilters";
import TablePortrait from "./TablePortrait";
import AtlasTalents from "./AtlasTalents";
import type { StageMap, Terrain } from "./stageTypes";
import { filterStageVehicles, initialFilters, terrainTraits, type StageVehicle, type VehicleFilters } from "./stageVehicles";
import "./stage-vehicles.css";

const phaseNames = ["炮击", "接近", "缠斗"];
const pageSize = 12;
const toggle = (names: string[], value: string) => names.includes(value) ? names.filter(n => n !== value) : [...names, value];
export type RenderVehicleFilters = (props: {
  air: boolean; initial: Filters; onConfirm: (next: Filters) => void; onClose: () => void;
}) => ReactNode;
type Props = {
  filterOpen: boolean; setFilterOpen: (open: boolean) => void; renderFilters: RenderVehicleFilters;
  map: StageMap; terrain: Terrain; maidens: StageVehicle[]; nodeIndex: number;
  air: boolean; onAir: (air: boolean) => void; onOpen: (id: number) => void;
  expanded: boolean; onExpand: () => void; onCollapse: () => void;
};

export default function StageVehicleFilter({ map, terrain, maidens, nodeIndex, air, onAir, onOpen, expanded, onExpand, onCollapse, filterOpen, setFilterOpen, renderFilters }: Props) {
  const assault = map.category === "assault";
  const airAllowed = !map.requirements.some(r => r.text === "队伍中不能有航空钢舞姬");
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(0);
  const [previous, setPrevious] = useState(terrain);
  if (previous !== terrain) {
    const phase = previous.distances.indexOf(filters.minRange);
    setPrevious(terrain);
    setFilters({ ...filters, minRange: terrain.distances[phase] ?? 0, traits: [] });
    setPage(0);
  }
  const traits = terrainTraits(terrain, air);
  const talentGoal = map.requirements.find(r => r.kind === "formation" && r.text.includes("才艺总合"))?.text;
  const options = useMemo(() => {
    const pool = maidens.filter(m => (m.implemented || filters.card.includeUnimplemented) && (m.classId > 6) === air);
    const available = new Set(pool.flatMap(m => [...m.engineOptions, ...m.bodyOptions].flatMap(o => o.resistance)));
    const talents = new Map(pool.flatMap(m => m.talents.map(t => [t.name, t.image] as const)));
    return { available, talents };
  }, [maidens, air, filters.card.includeUnimplemented]);
  const card = filters.card;
  const applied = activeMainFilterCount(card);
  const requiredTalent = talentGoal?.match(/全队的(.+)才艺/)?.[1];
  const quickTalents = [...new Set([...(requiredTalent ? [requiredTalent] : []), ...card.talents])];
  const summary = [...card.className, ...card.nation, ...card.rarity, ...card.stage, ...card.magicCost, ...card.ammo,
    ...card.talents, card.huntTraits, card.includeUnimplemented ? "含未实装" : ""].filter(Boolean);
  const matches = useMemo(() => filterStageVehicles(maidens, { ...filters, air }), [maidens, filters, air]);
  const activeTraits = traits.filter(e => options.available.has(e.trait)).map(e => e.trait);
  const pages = Math.ceil(matches.length / pageSize);
  const update = (change: Partial<VehicleFilters>) => {
    setFilters(prev => ({ ...prev, ...change }));
    if (!expanded) onExpand();
    setPage(0);
  };
  function applyCard(next: Filters) {
    setFilterOpen(false);
    update({ card: next, talentLevel: next.talents.length ? filters.talentLevel : 1 });
  }
  return <section className="stage-panel sv" id="stage-vehicles" aria-label="筛选可用车">
    {filterOpen && renderFilters({ initial: card, air, onClose: () => setFilterOpen(false), onConfirm: applyCard })}
    <div className="sv-top">
      <h4>筛选可用车</h4>
      <span>第 {nodeIndex + 1} 战 · {terrain.name}</span>
      {airAllowed && <div className="sv-mode">{["陆钢", "空钢"].map((name,i) => <button key={name} aria-pressed={air === !!i} onClick={() => {
        if (air !== !!i) { onAir(!!i); update({ traits: [], card: { ...card, className: [] } }); }
      }}>{name}</button>)}</div>}
      <button className="sv-reset" onClick={() => { setFilters(initialFilters); setPage(0); onCollapse(); }}>重置</button>
      <button className="sv-show" aria-expanded={expanded} onClick={expanded ? onCollapse : onExpand}>{expanded ? "收起" : "查看"} {matches.length} 名{expanded ? " ▴" : " ▾"}</button>
    </div>
    <div className="sv-groups">
      <div className="sv-flags"><b>地形抗性</b>
        {traits.map(e => <button key={e.name} title={options.available.has(e.trait) ? e.description : "未收录对应抗性"} disabled={!options.available.has(e.trait)}
          aria-pressed={filters.traits.includes(e.trait)} onClick={() => update({ traits: toggle(filters.traits,e.trait) })}>
          <img src={e.image} alt="" />{e.trait}</button>)}
        {!traits.length && <span>无地形减益</span>}
        {activeTraits.length > 1 && <button className="sv-link" onClick={() => update({traits: filters.traits.length === activeTraits.length ? [] : activeTraits})}>{filters.traits.length === activeTraits.length ? "清空抗性" : "全选抗性"}</button>}
      </div>
      <div className="sv-flags"><b>射程 ≥</b>
        {terrain.distances.map((distance,i) => <button key={i} aria-pressed={filters.minRange === distance}
          onClick={() => update({minRange: filters.minRange === distance ? 0 : distance})}>{phaseNames[i]} {distance} m</button>)}
      </div>
    </div>
    {assault && quickTalents.length > 0 && <div className="sv-flags sv-talents"><b>才艺</b>
      {quickTalents.map(name => <button key={name} aria-pressed={card.talents.includes(name)}
        onClick={() => applyCard({ ...card, talents: toggle(card.talents, name) })}>
        {options.talents.get(name) && <img src={options.talents.get(name)} alt="" />}{name}</button>)}
      {card.talents.length > 0 && <select aria-label="单人才艺最低等级" value={filters.talentLevel} onChange={e => update({talentLevel: Number(e.target.value)})}>
        {[1,2,3].map(level => <option key={level} value={level}>单人才艺 ≥ {level} 级</option>)}
      </select>}
      {talentGoal && <span className="sv-goal">{talentGoal.replace("总合达到","合计 ≥ ")}</span>}
    </div>}
    <div className="sv-tools">
      <input type="search" placeholder="搜索车名或人名" aria-label="搜索车名或人名" value={filters.search} onChange={e => update({search:e.target.value})} />
      <div className="main-filter-launcher">
        <span>{applied ? summary.join(" · ") : "当前仅显示已实装钢舞姬"}</span>
        <button type="button" aria-haspopup="dialog" aria-expanded={filterOpen} onClick={() => setFilterOpen(true)}>筛选条件{applied ? <b>{applied}</b> : null}</button>
      </div>
    </div>
    {expanded && <>
      <div className="sv-count" aria-live="polite">符合条件 {matches.length} 名 · 按图纸从低到高排列{assault && " · 才艺按单人筛选"}</div>
      {matches.length ? <div className="sv-list">{matches.slice(page * pageSize,(page + 1) * pageSize).map(({m,ammo,range}) =>
        <article key={m.id}>
          <TablePortrait maiden={m} onOpen={onOpen} />
          <div><strong>{m.tank}</strong>{!m.implemented && <small> · 未实装</small>}
            <p title={ammo.name}>{card.ammo.length ? ammo.type : "射程"} {range} m</p>
            <AtlasTalents talents={m.talents} selected={card.talents} showUnfiltered={assault} />
          </div>
        </article>)}</div> : <p className="sv-empty">没有同时满足这些条件的钢舞姬。请调整筛选条件、抗性或射程。</p>}
      {pages > 1 && <nav aria-label="可用车翻页"><button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>{page + 1} / {pages}<button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>下一页</button></nav>}
    </>}
  </section>;
}
