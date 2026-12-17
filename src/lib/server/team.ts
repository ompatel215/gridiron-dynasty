import type { OwnedCard, User } from "@prisma/client";
import { getCard } from "../game/catalog";
import { FRANCHISE_BY_ID } from "../game/franchises";
import { autoLineup, autoRoster, buildTeamSheet, cardsToRoster, type Lineup } from "../game/lineup";
import { ROSTER_MAX } from "../game/positions";
import type { Tx } from "./db";

export function teamAbbr(name: string) {
  const words = name.trim().split(/\s+/);
  const s = words.length >= 2 ? words.map((w) => w[0]).join("") : name.replace(/[^A-Za-z]/g, "");
  return s.slice(0, 3).toUpperCase() || "YOU";
}

export function userTeamMeta(user: User) {
  const f = user.franchiseId ? FRANCHISE_BY_ID[user.franchiseId] : undefined;
  return {
    name: user.teamName ?? "My Team",
    abbr: teamAbbr(user.teamName ?? "My Team"),
    color: f?.primary ?? "#2f7de1",
  };
}

export function parseLineup(user: User): Lineup {
  try {
    return JSON.parse(user.lineup) as Lineup;
  } catch {
    return {};
  }
}

/** The user's team as it would take the field right now. */
export async function loadUserSheet(tx: Tx, user: User) {
  const owned = await tx.ownedCard.findMany({ where: { userId: user.id, onRoster: true } });
  const roster = cardsToRoster(owned);
  return { owned, roster, sheet: buildTeamSheet(userTeamMeta(user), roster, parseLineup(user)) };
}

/** Rebuild the roster (best 53) and lineup automatically from the whole collection. */
export async function autoBuild(tx: Tx, user: User) {
  const owned = await tx.ownedCard.findMany({ where: { userId: user.id } });
  // Only one copy of the same player can be on a roster.
  const pool = dedupePlayers(cardsToRoster(owned));
  const lineup = autoLineup(pool);
  const rosterIds = autoRoster(pool, lineup);
  await tx.ownedCard.updateMany({ where: { userId: user.id }, data: { onRoster: false } });
  await tx.ownedCard.updateMany({ where: { userId: user.id, id: { in: rosterIds } }, data: { onRoster: true } });
  await tx.user.update({ where: { id: user.id }, data: { lineup: JSON.stringify(lineup) } });
  return { lineup, rosterIds };
}

function dedupePlayers<T extends { cardId: string; ovr: number; key: string }>(pool: T[]): T[] {
  const best = new Map<string, T>();
  for (const p of pool) {
    const pid = getCard(p.cardId).playerId;
    const cur = best.get(pid);
    if (!cur || p.ovr > cur.ovr) best.set(pid, p);
  }
  return [...best.values()];
}

/** Remove cards that are leaving the collection from the lineup JSON. */
export async function dropFromLineup(tx: Tx, user: User, ownedIds: string[]) {
  const lineup = parseLineup(user);
  let changed = false;
  for (const [slot, id] of Object.entries(lineup)) {
    if (id && ownedIds.includes(id)) {
      delete lineup[slot as keyof Lineup];
      changed = true;
    }
  }
  if (changed) await tx.user.update({ where: { id: user.id }, data: { lineup: JSON.stringify(lineup) } });
}

/** Newly acquired cards join the roster automatically while there is room. */
export async function addToRosterIfRoom(tx: Tx, userId: string, ownedIds: string[]) {
  const count = await tx.ownedCard.count({ where: { userId, onRoster: true } });
  const room = Math.max(0, ROSTER_MAX - count);
  if (room) await tx.ownedCard.updateMany({ where: { id: { in: ownedIds.slice(0, room) } }, data: { onRoster: true } });
}

export function ownedView(o: OwnedCard) {
  const c = getCard(o.cardId);
  let stats: Record<string, number> = {};
  try {
    stats = JSON.parse(o.stats);
  } catch {}
  return {
    id: o.id,
    card: c,
    onRoster: o.onRoster,
    injuryWeeks: o.injuryWeeks,
    injuryNote: o.injuryNote,
    stats,
    acquiredAt: o.acquiredAt,
  };
}
