import { matchesCraftResistances } from "./resistanceFilters.ts";

export type ResistanceDomain = "ground" | "air";
export type Filters = { resistanceDomain: ResistanceDomain; nation: string[]; className: string[]; rarity: string[]; stage: string[]; magicCost: string[]; ammo: string[]; engineResistance: string[]; bodyResistance: string[]; talents: string[]; huntTraits: string; includeUnimplemented: boolean; allowCrossCraftResistance: boolean };
export type MultiFilterKey = Exclude<keyof Filters, "huntTraits" | "includeUnimplemented" | "allowCrossCraftResistance" | "resistanceDomain">;

export const emptyFilters: Filters = { resistanceDomain: "ground", nation: [], className: [], rarity: [], stage: [], magicCost: [], ammo: [], engineResistance: [], bodyResistance: [], talents: [], huntTraits: "", includeUnimplemented: false, allowCrossCraftResistance: false };

export function activeMainFilterCount(filters: Filters) {
  return Object.entries(filters).reduce((sum, [key, value]) => sum + (key === "allowCrossCraftResistance" || key === "resistanceDomain" ? 0 : Array.isArray(value) ? value.length : value ? 1 : 0), 0);
}

export type FilterableMaiden = {
  implemented: boolean; nation: string; className: string; rarity: string; stage: string; magicCostGroup: string;
  ammo: string[]; engineOptions: { resistance: string[] }[]; bodyOptions: { resistance: string[] }[];
  talents: { name: string }[]; huntTraits: { task: string; name: string }[];
};

export function matchesMaidenFilters(row: FilterableMaiden, filters: Filters) {
  return (filters.includeUnimplemented || row.implemented)
    && (!filters.nation.length || filters.nation.includes(row.nation))
    && (!filters.className.length || filters.className.includes(row.className))
    && (!filters.rarity.length || filters.rarity.includes(row.rarity))
    && (!filters.stage.length || filters.stage.includes(row.stage))
    && (!filters.magicCost.length || filters.magicCost.includes(row.magicCostGroup))
    && (!filters.ammo.length || filters.ammo.every((type) => row.ammo.includes(type)))
    && matchesCraftResistances(row.engineOptions, filters.engineResistance, filters.allowCrossCraftResistance)
    && matchesCraftResistances(row.bodyOptions, filters.bodyResistance, filters.allowCrossCraftResistance)
    && filters.talents.every((talent) => row.talents.some((item) => item.name === talent))
    && (!filters.huntTraits || row.huntTraits.some((item) => `${item.task} ${item.name}` === filters.huntTraits));
}
