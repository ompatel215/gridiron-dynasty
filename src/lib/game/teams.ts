import { franchiseCards } from "./catalog";
import { FRANCHISE_BY_ID } from "./franchises";
import { autoLineup, buildTeamSheet, rosterPlayerFromCard, type TeamSheet } from "./lineup";

const cache = new Map<string, TeamSheet>();

/** A CPU franchise's team: its own catalog players, shifted by a difficulty offset. */
export function cpuTeamSheet(franchiseId: string, offset = 0): TeamSheet {
  const key = `${franchiseId}:${offset}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = FRANCHISE_BY_ID[franchiseId];
  const roster = franchiseCards(franchiseId).map((c) => rosterPlayerFromCard(c.id, c, false, offset));
  const sheet = buildTeamSheet({ name: `${f.city} ${f.name}`, abbr: f.id, color: f.primary }, roster, autoLineup(roster));
  cache.set(key, sheet);
  return sheet;
}
