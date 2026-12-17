// Daily, weekly and milestone challenges. Progress is driven by game events.
export type ChallengeEvent =
  | "game_played" | "game_won" | "td" | "pass_td" | "rush_yds" | "sack"
  | "pack_opened" | "set_completed" | "card_sold" | "h2h_played"
  | "season_completed" | "playoffs_made" | "championship"
  | "collection_size" | "own_elite" | "own_legend";

export type Period = "daily" | "weekly" | "milestone";

export interface ChallengeDef {
  id: string;
  period: Period;
  title: string;
  event: ChallengeEvent;
  target: number;
  reward: number;
  /** "max": progress is the highest value seen (for totals like collection size) */
  mode?: "add" | "max";
}

export const CHALLENGES: ChallengeDef[] = [
  { id: "d-win1", period: "daily", title: "Win a game", event: "game_won", target: 1, reward: 750 },
  { id: "d-play3", period: "daily", title: "Play 3 games", event: "game_played", target: 3, reward: 1000 },
  { id: "d-pack1", period: "daily", title: "Open a pack", event: "pack_opened", target: 1, reward: 500 },
  { id: "d-td4", period: "daily", title: "Score 4 touchdowns", event: "td", target: 4, reward: 600 },

  { id: "w-win5", period: "weekly", title: "Win 5 games", event: "game_won", target: 5, reward: 5000 },
  { id: "w-ptd15", period: "weekly", title: "Throw 15 touchdown passes", event: "pass_td", target: 15, reward: 3000 },
  { id: "w-rush600", period: "weekly", title: "Rush for 600 yards", event: "rush_yds", target: 600, reward: 3000 },
  { id: "w-sack12", period: "weekly", title: "Record 12 sacks", event: "sack", target: 12, reward: 3000 },
  { id: "w-set1", period: "weekly", title: "Complete a set", event: "set_completed", target: 1, reward: 2500 },
  { id: "w-h2h2", period: "weekly", title: "Play 2 head-to-head games", event: "h2h_played", target: 2, reward: 2000 },

  { id: "m-win1", period: "milestone", title: "First victory", event: "game_won", target: 1, reward: 1000 },
  { id: "m-win10", period: "milestone", title: "Win 10 games", event: "game_won", target: 10, reward: 5000 },
  { id: "m-win50", period: "milestone", title: "Win 50 games", event: "game_won", target: 50, reward: 20000 },
  { id: "m-win100", period: "milestone", title: "Win 100 games", event: "game_won", target: 100, reward: 50000 },
  { id: "m-season1", period: "milestone", title: "Finish a season", event: "season_completed", target: 1, reward: 5000 },
  { id: "m-playoffs", period: "milestone", title: "Make the playoffs", event: "playoffs_made", target: 1, reward: 5000 },
  { id: "m-champ", period: "milestone", title: "Win the Championship Bowl", event: "championship", target: 1, reward: 25000 },
  { id: "m-packs10", period: "milestone", title: "Open 10 packs", event: "pack_opened", target: 10, reward: 4000 },
  { id: "m-packs50", period: "milestone", title: "Open 50 packs", event: "pack_opened", target: 50, reward: 15000 },
  { id: "m-coll100", period: "milestone", title: "Own 100 cards", event: "collection_size", target: 100, reward: 5000, mode: "max" },
  { id: "m-coll250", period: "milestone", title: "Own 250 cards", event: "collection_size", target: 250, reward: 15000, mode: "max" },
  { id: "m-elite", period: "milestone", title: "Own an Elite player", event: "own_elite", target: 1, reward: 5000, mode: "max" },
  { id: "m-legend", period: "milestone", title: "Own a Legend", event: "own_legend", target: 1, reward: 20000, mode: "max" },
  { id: "m-sell25", period: "milestone", title: "Sell 25 cards", event: "card_sold", target: 25, reward: 2500 },
];

export const CHALLENGE_BY_ID = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<string, ChallengeDef>;

export function periodKey(period: Period, now = new Date()): string {
  if (period === "milestone") return "all";
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (period === "daily") return d.toISOString().slice(0, 10);
  // ISO week
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
