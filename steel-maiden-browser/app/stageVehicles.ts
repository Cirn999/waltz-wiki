import type { PortraitMaiden } from "./TablePortrait";
import type { Terrain } from "./stageTypes";
import { matchesMaidenFilters, emptyFilters, type FilterableMaiden, type Filters } from "./maidenFilters.ts";

type Ammo = { type: string; name: string; stats: { key: string; value: number }[] };
export type StageVehicle = PortraitMaiden & Omit<FilterableMaiden, "talents"> & {
  allAmmunition: Ammo[];
  talents: { name: string; level: number; image: string }[];
};

export type VehicleFilters = {
  air: boolean; search: string; card: Filters;
  traits: string[]; minRange: number; talentLevel: number;
};
export const initialFilters: VehicleFilters = {
  air: false, search: "", card: emptyFilters, traits: [], minRange: 0, talentLevel: 1,
};

export function terrainTraits(terrain: Terrain, air: boolean) {
  return (air ? terrain.airEffects : terrain.effects)
    .filter(e => !["宽沟", "潮气"].includes(e.name))
    .map(e => ({ ...e, trait: ["广阔", "硬地"].includes(e.name) ? e.name + "适应" : "抗" + e.name }));
}

// Always test one engine + one body, regardless of the atlas cross-craft setting.
function coversTerrain(vehicle: StageVehicle, traits: string[]) {
  return !traits.length || vehicle.engineOptions.some(engine =>
    vehicle.bodyOptions.some(body => traits.every(trait =>
      engine.resistance.includes(trait) || body.resistance.includes(trait))));
}

export function filterStageVehicles(maidens: StageVehicle[], f: VehicleFilters) {
  const query = f.search.trim().toLowerCase();
  const card = { ...f.card, allowCrossCraftResistance: false };
  return maidens.flatMap(m => {
    if ((m.classId > 6) !== f.air || !matchesMaidenFilters(m, card)
      || !(m.tank + " " + m.person).toLowerCase().includes(query)
      || !f.card.talents.every(name => m.talents.some(t => t.name === name && t.level >= f.talentLevel))) return [];
    if (!coversTerrain(m, f.traits)) return [];
    let ammo: Ammo | undefined;
    let range = 0;
    for (const option of m.allAmmunition) {
      if (f.card.ammo.length && !f.card.ammo.includes(option.type)) continue;
      const value = option.stats.find(s => s.key === "射程")?.value;
      if (value == null || value < f.minRange) continue;
      if (!ammo || value > range) {
        ammo = option;
        range = value;
      }
    }
    return ammo ? [{ m, ammo, range }] : [];
  }).sort((a,b) => Number(a.m.stage.slice(1)) - Number(b.m.stage.slice(1)) || a.m.id - b.m.id);
}
