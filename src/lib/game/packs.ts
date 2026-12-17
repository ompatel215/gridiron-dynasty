// Pack definitions. Odds are per card slot and shown to players exactly as written here.
import { CARDS, type Card } from "./catalog";
import { TIERS, type Tier } from "./config";
import { DEFENSE_SLOTS, OFFENSE_SLOTS, SLOT_POSITIONS, type Position } from "./positions";
import { weightedPick, type Rng } from "./rng";

export type Odds = Partial<Record<Tier, number>>; // percentages, should sum to 100

export interface PackSlot {
  count: number;
  odds: Odds;
  label?: string;
}

export interface PackDef {
  id: string;
  name: string;
  description: string;
  price: number;
  slots: PackSlot[];
  positions?: Position[]; // restrict pool
  color: string;
}

const OFFENSE_POS: Position[] = ["QB", "RB", "FB", "WR", "TE", "OT", "OG", "C"];
const DEFENSE_POS: Position[] = ["DE", "DT", "OLB", "MLB", "CB", "FS", "SS"];

export const PACKS: PackDef[] = [
  {
    id: "bronze", name: "Bronze Pack", description: "Five cards, mostly bronze. Great for filling depth.", price: 2000, color: "#b0763a",
    slots: [{ count: 5, odds: { bronze: 88, silver: 11.5, gold: 0.5 } }],
  },
  {
    id: "silver", name: "Silver Pack", description: "Five cards with a strong chance at silver.", price: 6000, color: "#9aa4b1",
    slots: [{ count: 5, odds: { bronze: 50, silver: 46, gold: 4 } }],
  },
  {
    id: "gold", name: "Gold Pack", description: "Six cards with one guaranteed Gold or better.", price: 20000, color: "#d4a63a",
    slots: [
      { count: 5, odds: { bronze: 30, silver: 60, gold: 10 } },
      { count: 1, odds: { gold: 96, elite: 4 }, label: "Guaranteed Gold+" },
    ],
  },
  {
    id: "offense", name: "Offense Pack", description: "Five offensive players, one guaranteed Gold+.", price: 25000, color: "#2f7de1", positions: OFFENSE_POS,
    slots: [
      { count: 4, odds: { bronze: 25, silver: 63, gold: 12 } },
      { count: 1, odds: { gold: 94, elite: 6 }, label: "Guaranteed Gold+" },
    ],
  },
  {
    id: "defense", name: "Defense Pack", description: "Five defensive players, one guaranteed Gold+.", price: 25000, color: "#d6452f", positions: DEFENSE_POS,
    slots: [
      { count: 4, odds: { bronze: 25, silver: 63, gold: 12 } },
      { count: 1, odds: { gold: 94, elite: 6 }, label: "Guaranteed Gold+" },
    ],
  },
  {
    id: "premium", name: "Premium Gold Pack", description: "Eight cards, two guaranteed Gold+.", price: 50000, color: "#e0b84a",
    slots: [
      { count: 6, odds: { bronze: 15, silver: 65, gold: 19, elite: 1 } },
      { count: 2, odds: { gold: 91, elite: 9 }, label: "Guaranteed Gold+" },
    ],
  },
  {
    id: "elite", name: "Elite Pack", description: "Five cards with one guaranteed Elite.", price: 110000, color: "#7b4ae2",
    slots: [
      { count: 4, odds: { silver: 45, gold: 52, elite: 3 } },
      { count: 1, odds: { elite: 95, legend: 5 }, label: "Guaranteed Elite+" },
    ],
  },
  {
    id: "legend", name: "Legend Pack", description: "Three cards, one Elite or better with a real shot at a Legend.", price: 200000, color: "#16b8a6",
    slots: [
      { count: 2, odds: { gold: 50, elite: 47, legend: 3 } },
      { count: 1, odds: { elite: 80, legend: 20 }, label: "Best card" },
    ],
  },
];

export const PACK_BY_ID = Object.fromEntries(PACKS.map((p) => [p.id, p])) as Record<string, PackDef>;

const poolCache = new Map<string, Card[]>();
function pool(tier: Tier, positions?: Position[]): Card[] {
  const key = `${tier}:${positions?.join(",") ?? "*"}`;
  let p = poolCache.get(key);
  if (!p) {
    p = CARDS.filter((c) => c.tier === tier && (!positions || positions.includes(c.pos)));
    poolCache.set(key, p);
  }
  return p;
}

function rollTier(r: Rng, odds: Odds): Tier {
  return weightedPick(r, TIERS.filter((t) => (odds[t] ?? 0) > 0).map((t) => ({ item: t, weight: odds[t]! })));
}

export function randomCard(r: Rng, tier: Tier, positions?: Position[]): Card {
  let p = pool(tier, positions);
  if (!p.length) p = pool(tier);
  return p[Math.floor(r() * p.length)];
}

export function openPack(def: PackDef, r: Rng): Card[] {
  const out: Card[] = [];
  for (const slot of def.slots) for (let i = 0; i < slot.count; i++) out.push(randomCard(r, rollTier(r, slot.odds), def.positions));
  return out;
}

/** Expected coin value of a pack at full card value (used to keep packs from being free money). */
export function expectedValue(def: PackDef): number {
  let ev = 0;
  for (const slot of def.slots) {
    for (const t of TIERS) {
      const pct = (slot.odds[t] ?? 0) / 100;
      if (!pct) continue;
      const p = pool(t, def.positions);
      const mean = p.reduce((s, c) => s + c.value, 0) / p.length;
      ev += slot.count * pct * mean;
    }
  }
  return Math.round(ev);
}

/** Starter pack: one bronze/silver player for every lineup slot, plus bronze depth and one gold. */
export function starterPack(r: Rng): Card[] {
  const out: Card[] = [];
  for (const slot of [...OFFENSE_SLOTS, ...DEFENSE_SLOTS, "K", "P"] as const) {
    const pos = SLOT_POSITIONS[slot][0];
    out.push(randomCard(r, r() < 0.3 ? "silver" : "bronze", [pos]));
  }
  const depth: Position[] = ["QB", "RB", "WR", "WR", "TE", "OT", "OG", "C", "DE", "DT", "OLB", "MLB", "CB", "CB", "FS", "SS"];
  for (const pos of depth) out.push(randomCard(r, "bronze", [pos]));
  out.push(randomCard(r, "gold"));
  return out;
}
