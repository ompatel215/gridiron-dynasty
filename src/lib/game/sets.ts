// Sets: hand in a group of cards, get a better random card back.
import type { Tier } from "./config";

export interface SetDef {
  id: string;
  name: string;
  description: string;
  requires: { tier: Tier; count: number };
  reward: { tier: Tier; minOvr?: number };
  repeatable: boolean;
}

export const SETS: SetDef[] = [
  { id: "bronze-up", name: "Bronze Upgrade", description: "Trade 5 Bronze players for a random Silver player.", requires: { tier: "bronze", count: 5 }, reward: { tier: "silver" }, repeatable: true },
  { id: "silver-up", name: "Silver Upgrade", description: "Trade 5 Silver players for a random Gold player.", requires: { tier: "silver", count: 5 }, reward: { tier: "gold" }, repeatable: true },
  { id: "gold-up", name: "Gold Upgrade", description: "Trade 8 Gold players for a random Elite player.", requires: { tier: "gold", count: 8 }, reward: { tier: "elite" }, repeatable: true },
  { id: "elite-up", name: "Elite Upgrade", description: "Trade 6 Elite players for a random Legend.", requires: { tier: "elite", count: 6 }, reward: { tier: "legend" }, repeatable: true },
];

export const SET_BY_ID = Object.fromEntries(SETS.map((s) => [s.id, s])) as Record<string, SetDef>;
