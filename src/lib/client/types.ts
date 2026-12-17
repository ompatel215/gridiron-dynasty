import type { Card } from "@/lib/game/catalog";
export type { Card };

export interface OwnedView {
  id: string;
  card: Card;
  onRoster: boolean;
  injuryWeeks: number;
  injuryNote: string | null;
  stats: Record<string, number>;
  acquiredAt: string;
  inLineup?: boolean;
}

export interface Me {
  id: string;
  email: string;
  username: string | null;
  teamName: string | null;
  franchiseId: string | null;
  coins: number;
  onboarded: boolean;
  starterOpened: boolean;
  tutorialStep: number;
  cardCount: number;
  gamesPlayed: number;
  packsOpened: number;
  hasSeason: boolean;
  team: { name: string; abbr: string; color: string } | null;
}
