/* eslint-disable @next/next/no-img-element -- approved raster rank patches */
import { cardCostCanvas, cardRankBox, type CardCost } from "./cardAtlasCost";

export default function CardCostMedal({ cost }: { cost: CardCost | null }) {
  if (!cost) return null;
  const { left, top, size } = cardRankBox(cost.metal);
  return <img className="atlas-cost" data-cost-group={cost.label} src={cost.image}
    alt={`魔改费用 ${cost.label}`} loading="lazy" decoding="async" style={{
      left: `${left / cardCostCanvas.width * 100}%`, top: `${top / cardCostCanvas.height * 100}%`,
      width: `${size / cardCostCanvas.width * 100}%`, height: `${size / cardCostCanvas.height * 100}%`,
    }} />;
}
