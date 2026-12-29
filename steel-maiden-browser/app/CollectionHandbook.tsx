"use client";
/* eslint-disable @next/next/no-img-element -- Original game icons from the local item catalog. */
import { useState } from "react";
import { collectionTotals, type Collections } from "./itemCollections";
import "./collections.css";

type Entry = { id: number; name: string; image: string };
const number = (n: number) => n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

export default function CollectionHandbook({ data, items, query, chapter, onReset }: {
  data: Collections; items: Entry[]; query: string; chapter: string; onReset: () => void;
}) {
  const [counts, setCounts] = useState<Record<number, number>>({});
  const item = new Map(items.map(row => [row.id, row]));
  const factor = item.get(data.factorId)!;
  const { groups, active, hourly, day, total } = collectionTotals(data.boxes, counts);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visible = groups.filter(box => {
    if (chapter && !box.sources.some(s => s.code === chapter)) return false;
    const keys = [box.number, box.number + "号", factor.name, "宝箱 藏品",
      ...box.sources.map(s => s.code + " " + s.name),
      ...[box.id, ...box.options.map(o => o.id)].map(id => id + " " + item.get(id)!.name)].join(" ").toLowerCase();
    return words.every(word => keys.includes(word));
  });
  const change = (id: number, value: number) => setCounts(prev => ({
    ...prev, [id]: Math.max(0, Math.min(9999, Math.trunc(value) || 0)),
  }));
  return <section className="collection-book" aria-label="宝箱与藏品">
    <div className="collection-summary">
      <div><img src={factor.image} alt="" /><div><h2>拓扑因子</h2><small>已选 {active} / {groups.length} 组</small></div></div>
      <dl aria-live="polite">
        <div><dt>初始每小时</dt><dd>+{number(hourly)}</dd></div>
        <div><dt>前 24 小时</dt><dd>{number(day)}</dd></div>
        <div><dt>全部生效完毕</dt><dd>{number(total)}</dd></div>
      </dl>
      <button disabled={!active} onClick={() => setCounts({})}>清空数量</button>
    </div>
    <p className="collection-help">填入准备使用的藏品数量，按同时启用估算。同号只延长时间，不同编号的回复量可叠加。筛选不会清空已选数量。</p>
    <p className="collection-help">主线 27 卷及对应捷径获 S 评价时有机会掉落。每箱随机开出一件藏品，百分比为开箱权重。宝箱与藏品攒够 10 件可批量使用。</p>
    <div className="collection-grid">
      {visible.map(box => <article key={box.id} className="collection-group" data-chest={box.number}>
        <header><img src={item.get(box.id)!.image} alt="" />
          <div><small>{box.number} 号 · 单箱平均 {number(box.mean)} 因子</small><h3>{item.get(box.id)!.name}</h3></div>
          <strong>+{box.rate}<small> / 小时</small></strong>
        </header>
        <div className="collection-sources">{box.sources.map(s => <div key={s.code}>{s.code} {s.name} · 第 {s.battles.join("、")} 战</div>)}</div>
        {box.options.map(o => {
          const entry = item.get(o.id)!;
          const count = counts[o.id] ?? 0;
          return <div className="collection-option" key={o.id}>
            <img src={entry.image} alt="" />
            <div><b>{entry.name}</b><small>{number(o.weight / 100000)}% · {o.hours} 小时 · {o.hours * box.rate} 因子</small></div>
            <div className="collection-count">
              <button aria-label={entry.name + "减一"} disabled={!count} onClick={() => change(o.id, count - 1)}>−</button>
              <input type="number" inputMode="numeric" min="0" max="9999" placeholder="0" aria-label={entry.name + "数量"} value={count || ""} onChange={e => change(o.id, Number(e.target.value))} />
              <button aria-label={entry.name + "加一"} disabled={count >= 9999} onClick={() => change(o.id, count + 1)}>＋</button>
            </div>
          </div>;
        })}
        <footer data-active={box.hours > 0}><span>合计 {number(box.hours)} 小时</span><strong>{number(box.total)} 因子</strong></footer>
      </article>)}
    </div>
    {!visible.length && <div className="item-empty"><p>没有匹配的宝箱或藏品</p><button onClick={onReset}>重置筛选</button></div>}
  </section>;
}

