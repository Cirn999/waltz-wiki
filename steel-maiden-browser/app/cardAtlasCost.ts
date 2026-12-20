import artwork from "../public/art/card-atlas/rank/manifest.json" with { type: "json" };

export const cardCostGroups = ["N1", "N2", "N3", "N3+", "N4-", "N4", "N4+", "N5-", "N5", "N5+", "N6-", "N6", "N6+"] as const;
export type CardCostGroup = typeof cardCostGroups[number];
export type CardFrameMetal = "copper" | "silver" | "gold";
export type CardCost = { label: CardCostGroup; metal: CardFrameMetal; image: string };

const rarityBounds: Readonly<Record<string, { width: number; height: number; visibleCenterX: number }>> = artwork.rarities;
export const cardCostCanvas = artwork.canvas;
export const cardCostFrames = artwork.frames;

export function cardCostStyle(label: string): CardCost | null {
  if (!(cardCostGroups as readonly string[]).includes(label)) return null;
  const tier = Number(label[1]), group = label as CardCostGroup;
  return { label: group, metal: tier <= 2 ? "copper" : tier <= 4 ? "silver" : "gold", image: artwork.ranks[group] };
}

// Align each patch to the inside of the original frame, clear of the name and vertical portrait label.
export function cardRankBox(metal: CardFrameMetal) {
  const frame = cardCostFrames[metal];
  const size = 254;
  return { left: frame.right - size, top: frame.bottom - size, size };
}

/** Position the painted chevrons, not the icon's transparent image box.
 * Match the unchanged 6%-wide, 7.3%-high contain box in card-atlas.css.
 */
export function cardRarityLeft(metal: CardFrameMetal, icon: string): number {
  const boxWidth = cardCostCanvas.width * .06, boxHeight = cardCostCanvas.height * .073;
  const bounds = rarityBounds[icon];
  const fit = bounds ? Math.min(boxWidth / bounds.width, boxHeight / bounds.height) : 0;
  const visibleOffset = bounds ? (bounds.visibleCenterX - bounds.width / 2) * fit : 0;
  return (cardCostFrames[metal].shoulderX - boxWidth / 2 - visibleOffset) / cardCostCanvas.width * 100;
}
