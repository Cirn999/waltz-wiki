export type Chest = {
  id: number;
  number: number;
  effectId: number;
  rate: number;
  sources: { code: string; name: string; battles: number[] }[];
  options: { id: number; hours: number; weight: number }[];
};

export type Collections = {
  factorId: number;
  boxes: Chest[];
};

export function collectionTotals(boxes: Chest[], counts: Record<number, number>) {
  const groups = boxes.map(box => {
    const hours = box.options.reduce((sum, o) => sum + o.hours * (counts[o.id] ?? 0), 0);
    const mean = box.options.reduce((sum, o) => sum + o.hours * o.weight, 0)
      / box.options.reduce((sum, o) => sum + o.weight, 0) * box.rate;
    return { ...box, hours, mean, total: hours * box.rate };
  });
  const active = groups.filter(group => group.hours > 0);
  return {
    groups, active: active.length,
    hourly: active.reduce((sum, g) => sum + g.rate, 0),
    day: active.reduce((sum, g) => sum + g.rate * Math.min(24, g.hours), 0),
    total: active.reduce((sum, g) => sum + g.total, 0),
  };
}

