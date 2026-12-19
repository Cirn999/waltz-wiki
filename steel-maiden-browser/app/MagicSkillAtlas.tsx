"use client";
/* eslint-disable @next/next/no-img-element -- original local skill sprites */
import { useMemo, useState } from "react";
import TablePortrait, { type PortraitMaiden } from "./TablePortrait";
import "./magic-skill-atlas.css";

type MagicOrdnanceLevel = { level: number; intensity: number; timing: string; effect: string; condition: string };
export type MagicOrdnance = { trendId: number; talentId: number; skillId: number; name: string; image: string; levels: MagicOrdnanceLevel[] };
type Member = PortraitMaiden & { implemented: boolean; magicOrdnance: MagicOrdnance[] };
type SkillEntry = { skill: MagicOrdnance; members: Member[]; phase: string; search: string };
type Props = { maidens: Member[]; onOpenMaiden: (id: number, trendId: number, level: number) => void };
const phases = ["炮击", "接近", "缠斗"];

function indexSkills(maidens: Member[], includeUnreleased: boolean) {
  const index = new Map<number, SkillEntry>();
  for (const maiden of maidens) {
    if (!includeUnreleased && !maiden.implemented) continue;
    const seen = new Set<number>();
    for (const skill of maiden.magicOrdnance ?? []) {
      if (seen.has(skill.skillId)) continue;
      seen.add(skill.skillId);
      let entry = index.get(skill.skillId);
      if (!entry) {
        const levels = skill.levels;
        const timing = levels[0]?.timing ?? "";
        const phase = phases.find((item) => timing.startsWith(item)) ?? "其他";
        const search = [skill.name, skill.skillId, ...levels.flatMap((l) => [l.timing, l.effect, l.condition])].join(" ");
        entry = { skill, phase, search, members: [] };
        index.set(skill.skillId, entry);
      }
      entry.members.push(maiden);
    }
  }
  return [...index.values()].sort((a,b) => a.skill.skillId - b.skill.skillId);
}

function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return <label className="msa-search">
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="8.5" cy="8.5" r="5.8"/><path d="m13 13 4.6 4.6"/>
    </svg>
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

function SkillMembers({ members, onOpen }: { members: Member[]; onOpen: (id: number) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("");
  const classes = [...new Set(members.map((row) => row.className))];
  const needle = name.trim().toLowerCase();
  const shown = members.filter((row) => (!kind || row.className === kind)
    && (row.tank + " " + row.person).toLowerCase().includes(needle));
  return <section className="msa-members" aria-label="可用钢舞姬">
    <div className="msa-toolbar">
      <h3>可用钢舞姬 <span aria-live="polite">{shown.length === members.length ? members.length : `${shown.length} / ${members.length}`} 位</span></h3>
      <select aria-label="筛选车种" value={kind} onChange={(event) => setKind(event.target.value)}>
        <option value="">全部车种</option>
        {classes.map((item) => <option key={item}>{item}</option>)}
      </select>
      <SearchBox label="搜索车名或人名" value={name} onChange={setName}/>
    </div>
    {shown.length ? <ul className="msa-roster">
      {shown.map((row) => <li key={row.id} title={row.tank + " · " + row.person}>
        <TablePortrait maiden={row} onOpen={onOpen} />
        <span>{row.tank}</span>
        {!row.implemented && <small>未实装</small>}
      </li>)}
    </ul> : <div className="msa-empty">没有符合条件的钢舞姬<button onClick={() => { setKind(""); setName(""); }}>清除筛选</button></div>}
  </section>;
}

export default function MagicSkillAtlas({ maidens, onOpenMaiden }: Props) {
  const [includeUnreleased, setIncludeUnreleased] = useState(false);
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("");
  const [chosen, setChosen] = useState<number | null>(null);
  const [level, setLevel] = useState(1);
  const entries = useMemo(() => indexSkills(maidens, includeUnreleased), [maidens, includeUnreleased]);
  const terms = query.trim().replace(/降低(穿甲|装甲|回避|命中)/g, "$1 下降").split(/\s+/);
  const results = entries.filter((row) => (!phase || phase === row.phase) && terms.every((term) => row.search.includes(term)));
  const selected = results.find((row) => row.skill.skillId === chosen) ?? results[0];
  const skill = selected?.skill;
  const current = skill?.levels.find((row) => row.level === level) ?? skill?.levels[0];
  const phaseOptions = entries.some((row) => row.phase === "其他") ? [...phases, "其他"] : phases;

  return <section className="msa" aria-label="魔改技能图鉴">
    <aside className="msa-catalog">
      <div className="msa-heading">
        <h1>魔改技能图鉴</h1>
        <span aria-live="polite">{results.length === entries.length ? entries.length : `${results.length} / ${entries.length}`} 种辎械</span>
      </div>
      <SearchBox label="搜索技能名称或效果" value={query} onChange={setQuery} />
      <div className="msa-phases" role="group" aria-label="发动阶段">
        {["", ...phaseOptions].map((tag) => <button key={tag} type="button" aria-pressed={phase === tag} onClick={() => setPhase(tag)}>{tag || "全部"}</button>)}
      </div>
      <div className="msa-options" key={phase + ":" + query} role="group" aria-label="魔改辎械列表">
        {results.map(({ skill: item, members, phase: timing }) => <button key={item.skillId} type="button"
          aria-pressed={item.skillId === skill?.skillId}
          onClick={() => { setChosen(item.skillId); if (window.scrollY > 0) window.scrollTo({top:0,behavior:"instant"}); }}>
          <img src={item.image} alt="" />
          <span><b>{item.name}</b><small>{timing} · {members.length} 位</small></span>
        </button>)}
      </div>
      <label className="msa-inclusion"><input type="checkbox" checked={includeUnreleased} onChange={(event) => setIncludeUnreleased(event.target.checked)}/>包含未实装钢舞姬</label>
    </aside>
    {skill && selected ? <div className="msa-detail">
      <section className="msa-info" aria-label="技能详情">
        <div className="msa-skill">
          <img src={skill.image} alt="" />
          <div><h2>{skill.name}</h2><p>{current?.timing}</p></div>
        </div>
        <div className="msa-levels" role="group" aria-label="技能等级">
          <span>等级</span>
          {skill.levels.map((item) => <button key={item.level} type="button" aria-label={`技能 ${item.level} 级`}
            aria-pressed={current?.level === item.level} onClick={() => setLevel(item.level)}>{item.level}</button>)}
        </div>
        <div className="msa-description" aria-live="polite">
          <p>{current?.effect || "该级效果未配置"}</p>
          {current?.condition && <p><span>发动条件</span>{current.condition}</p>}
        </div>
      </section>
      <SkillMembers key={skill.skillId + ":" + includeUnreleased} members={selected.members} onOpen={(id) => onOpenMaiden(id, skill.trendId, level)} />
    </div> : <div className="msa-empty">没有符合条件的技能<button onClick={() => { setPhase(""); setQuery(""); }}>清除筛选</button></div>}
  </section>;
}
