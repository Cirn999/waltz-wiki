"use client";
/* eslint-disable @next/next/no-img-element -- reuse the client's local phase sprites */

import "./generation-tabs.css";

const generationIcons = ["/art/rarities/kpsj-031.webp", "/art/rarities/kpsj-033.webp", "/art/rarities/kpsj-030.webp", "/art/technology-ui/kpsj-045.png"];

export function GenerationIcon({ value }: { value: number }) {
  const icon = generationIcons[value - 1];
  if (icon) return <img src={icon} alt={`${value}期`} />;
  return <strong>{value}期</strong>;
}

export default function GenerationTabs({ selected, onSelect, label, available, className = "", compact = true }: {
  selected: number;
  onSelect: (generation: number) => void;
  label: string;
  available: number[];
  className?: string;
  compact?: boolean;
}) {
  return <div className={`technology-generation-tabs ${compact ? "generation-tabs-compact" : ""} ${className}`} role="group" aria-label={label}>
    {available.map((value) => <button key={value} type="button" className={selected === value ? "active" : ""} onClick={() => onSelect(value)} title={`${value}期`} aria-label={`${label}：${value}期`} aria-pressed={selected === value}><GenerationIcon value={value} /></button>)}
  </div>;
}
