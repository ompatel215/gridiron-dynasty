import { POSITION_VALUE_MULT, TIER_MIN_OVR, TIERS, VALUE_BANDS, VALUE_LEAK, type Tier } from "./config";
import { OVR_WEIGHTS, PREMIUM_ATTRS, type Attr, type Attributes, type Position } from "./positions";

function tierOvrRange(tier: Tier): [number, number] {
  const i = TIERS.indexOf(tier);
  const lo = tier === "bronze" ? 50 : TIER_MIN_OVR[tier];
  const hi = i < TIERS.length - 1 ? TIER_MIN_OVR[TIERS[i + 1]] - 1 : 99;
  return [lo, hi];
}

/**
 * Card value: placed inside its tier's coin band by OVR, then pushed up or down by
 * premium stats (speed above all for most positions). Cards with a weak key stat
 * lose value. Result can leak past the band edges for outliers.
 */
export function cardValue(pos: Position, tier: Tier, ovr: number, attrs: Attributes): number {
  const [lo, hi] = tierOvrRange(tier);
  let t = (ovr - lo) / Math.max(1, hi - lo);

  const prem = PREMIUM_ATTRS[pos];
  const premAvg = prem.reduce((s, a) => s + attrs[a], 0) / prem.length;
  t += ((premAvg - ovr) / 10) * 0.3;

  // Weak spots in weighted attributes drag the price down.
  for (const [a, w] of Object.entries(OVR_WEIGHTS[pos]) as [Attr, number][]) {
    if (w >= 2 && attrs[a] < ovr - 14) t -= 0.12;
  }

  t = Math.max(-VALUE_LEAK, Math.min(1 + VALUE_LEAK, t));
  const { floor, ceiling } = VALUE_BANDS[tier];
  const raw = floor * Math.pow(ceiling / floor, t) * (POSITION_VALUE_MULT[pos] ?? 1);
  return roundNice(raw);
}

function roundNice(v: number): number {
  if (v < 1000) return Math.max(50, Math.round(v / 25) * 25);
  if (v < 10000) return Math.round(v / 100) * 100;
  if (v < 100000) return Math.round(v / 500) * 500;
  return Math.round(v / 1000) * 1000;
}
