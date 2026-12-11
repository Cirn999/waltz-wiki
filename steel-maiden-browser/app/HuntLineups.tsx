"use client";
import { useState, type CSSProperties } from "react";
import { TablePortraitImage, type PortraitMaiden } from "./TablePortrait";
import content from "./hunt-lineups-data.json";
import "./hunt-lineups.css";

export default function HuntLineups({ maidens, initialScheme = "five" }: {
  maidens: readonly PortraitMaiden[];
  initialScheme?: "five" | "four";
}) {
  const [active, setActive] = useState<"five" | "four">(initialScheme);
  const byId = new Map(maidens.map((maiden) => [maiden.id, maiden]));
  const switchTo = (id: string) => setActive(id as "five" | "four");
  return <div className="hunt-lineups">
    <header className="hunt-toolbar">
      <div className="hunt-page-title"><h1>狩猎任务</h1><span className="hunt-subtitle">每队争霸胜利1次</span></div>
    <div className="hunt-switch" role="tablist" aria-label="选择狩猎阵容方案">
      {content.schemes.map((scheme) => <button key={scheme.id} id={"hunt-tab-" + scheme.id}
        type="button" role="tab" aria-selected={active === scheme.id}
        aria-controls={"hunt-panel-" + scheme.id} tabIndex={active === scheme.id ? 0 : -1}
        onClick={() => switchTo(scheme.id)}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const target = event.key === "Home" ? "five" : event.key === "End" ? "four" : active === "five" ? "four" : "five";
          switchTo(target);
          document.getElementById("hunt-tab-" + target)?.focus();
        }}
      >{scheme.title}<span>{scheme.score}点</span></button>)}
    </div>
    </header>
    {content.schemes.map((scheme) => <section className="hunt-panel" key={scheme.id}
      style={{ "--hunt-row-count": scheme.teams.length } as CSSProperties}
      id={"hunt-panel-" + scheme.id} role="tabpanel" aria-labelledby={"hunt-tab-" + scheme.id}
      hidden={active !== scheme.id}>
      <div className="hunt-summary">
      <div className="hunt-formula" aria-label={"特许49点，加刷图60点，加阵容任务" + scheme.special + "点"}>
        <div className="hunt-part"><span>特许</span><strong>{content.base.permit}</strong></div><span className="hunt-plus">＋</span>
        <div className="hunt-part"><span>刷图</span><strong>{content.base.maps}</strong></div><span className="hunt-plus">＋</span>
        <div className="hunt-part"><span>阵容</span><strong>{scheme.special}</strong></div>
      </div>
        <div className="hunt-result"><span>总积分</span><strong>{scheme.score}</strong><b>点</b></div>
      </div>
      <div className="hunt-teams">
      {scheme.teams.map((team, index) => <section className="hunt-team" key={index} aria-labelledby={"hunt-" + scheme.id + "-team-" + index}>
        <header className="hunt-team-top">
          <div className="hunt-team-title"><span className="hunt-number">{index + 1}</span><h2 id={"hunt-" + scheme.id + "-team-" + index}>{team.title}</h2></div>
          <div className="hunt-team-score"><strong>+{team.points}</strong><div className="hunt-running"><span>累计</span><b>{team.total}</b><small>点</small></div></div>
        </header>
        <div className="hunt-members">
          {team.members.map((id) => {
            const maiden = byId.get(id);
            if (!maiden) throw new Error("Missing hunting lineup maiden " + id);
            return <div className="hunt-member" key={id} data-maiden-id={id}>
              <TablePortraitImage maiden={maiden} /><div className="hunt-member-name">{maiden.tank}</div>
            </div>;
          })}
        </div>
        <div className="hunt-tasks" aria-label="本场新增任务积分">
          {team.tasks.map((task) => <div className="hunt-task" key={task.id}><span>{task.label}</span><b>+{task.points}</b></div>)}
        </div>
      </section>)}
      </div>
    </section>)}
  </div>;
}
