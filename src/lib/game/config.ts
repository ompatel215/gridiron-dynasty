// Every number a designer might want to tune lives here.
export const TIERS = ["bronze", "silver", "gold", "elite", "legend"] as const;
export type Tier = (typeof TIERS)[number];

export type Program = "base" | "rising" | "primetime" | "legends";
export const PROGRAM_LABEL: Record<Program, string> = {
  base: "Base", rising: "Rising Star", primetime: "Primetime", legends: "Legends",
};

export const TIER_LABEL: Record<Tier, string> = {
  bronze: "Bronze", silver: "Silver", gold: "Gold", elite: "Elite", legend: "Legend",
};

/** OVR at or above which a card belongs to a tier. */
export const TIER_MIN_OVR: Record<Tier, number> = {
  bronze: 0, silver: 65, gold: 75, elite: 85, legend: 92,
};

export function tierForOvr(ovr: number): Tier {
  if (ovr >= TIER_MIN_OVR.legend) return "legend";
  if (ovr >= TIER_MIN_OVR.elite) return "elite";
  if (ovr >= TIER_MIN_OVR.gold) return "gold";
  if (ovr >= TIER_MIN_OVR.silver) return "silver";
  return "bronze";
}

/**
 * Coin value band per tier. A typical card lands between floor and ceiling;
 * outliers (great or poor stats for their tier) can leak past either end.
 */
export const VALUE_BANDS: Record<Tier, { floor: number; ceiling: number }> = {
  bronze: { floor: 50, ceiling: 320 },
  silver: { floor: 450, ceiling: 2500 },
  gold: { floor: 2500, ceiling: 15000 },
  elite: { floor: 15000, ceiling: 80000 },
  legend: { floor: 80000, ceiling: 450000 },
};

/** How far past a band edge an outlier can go, as a fraction of the band (in log space). */
export const VALUE_LEAK = 0.45;

/** Position price multipliers (kickers are cheap, quarterbacks are not). */
export const POSITION_VALUE_MULT: Record<string, number> = {
  QB: 1.5, RB: 1.0, FB: 0.6, WR: 1.15, TE: 0.9, OT: 0.9, OG: 0.75, C: 0.75,
  DE: 1.1, DT: 0.9, OLB: 0.95, MLB: 0.95, CB: 1.1, FS: 0.95, SS: 0.9, K: 0.45, P: 0.4,
};

export const QUICK_SELL_RATE = 0.9; // sell for 90% of value
export const BUY_RATE = 1.0; // buy for 100% of value

export const STARTING_COINS = 10000;

export const DIFFICULTIES = {
  rookie: { label: "Rookie", cpuOffset: -14, rewardMult: 0.6 },
  pro: { label: "Pro", cpuOffset: -6, rewardMult: 1.0 },
  allpro: { label: "All-Pro", cpuOffset: 0, rewardMult: 1.5 },
  legend: { label: "Legend", cpuOffset: 6, rewardMult: 2.2 },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;

export const SEASON_REWARDS = {
  gamePlayed: 400,
  win: 1100,
  tie: 500,
  playoffWin: 4000,
  makePlayoffs: 5000,
  championship: 25000,
  divisionTitle: 3000,
};

export const H2H_REWARDS = { win: 600, loss: 150, dailyRewardedGames: 5 };

/** Same-franchise chemistry bonus among starters: count threshold -> OVR boost for those players. */
export const CHEMISTRY_TIERS = [
  { count: 3, boost: 1 },
  { count: 6, boost: 2 },
  { count: 10, boost: 3 },
];
