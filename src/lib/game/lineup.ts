import { getCard, type Card } from "./catalog";
import { CHEMISTRY_TIERS } from "./config";
import {
  ATTRS, DEFENSE_SLOTS, LINEUP_SLOTS, OFFENSE_SLOTS, ROSTER_MAX, SLOT_POSITIONS,
  type Attributes, type Position, type Slot,
} from "./positions";

/** A card as it takes the field: identified by owned-card id (or catalog id for CPU teams). */
export interface RosterPlayer {
  key: string;
  cardId: string;
  name: string;
  pos: Position;
  ovr: number;
  franchiseId: string;
  attrs: Attributes;
  injured: boolean;
  replacement?: boolean;
}

export type Lineup = Partial<Record<Slot, string>>; // slot -> player key

export interface TeamSheet {
  name: string;
  abbr: string;
  color: string;
  starters: Record<Slot, RosterPlayer>;
  bench: RosterPlayer[];
  chemistry: { franchiseId: string; count: number; boost: number }[];
  ratings: { overall: number; offense: number; defense: number; special: number };
}

export function rosterPlayerFromCard(key: string, card: Card, injured = false, attrOffset = 0): RosterPlayer {
  const attrs = { ...card.attrs };
  if (attrOffset) for (const a of ATTRS) attrs[a] = clamp99(attrs[a] + attrOffset);
  return {
    key, cardId: card.id, name: card.name, pos: card.pos, ovr: card.ovr + attrOffset,
    franchiseId: card.franchiseId, attrs, injured,
  };
}

export function replacementPlayer(pos: Position, slot: string): RosterPlayer {
  const attrs = {} as Attributes;
  for (const a of ATTRS) attrs[a] = 45;
  return {
    key: `repl-${slot}`, cardId: "", name: "Replacement Player", pos, ovr: 45,
    franchiseId: "", attrs, injured: false, replacement: true,
  };
}

const clamp99 = (v: number) => Math.max(1, Math.min(99, v));

/** Best-available fill for every slot from a pool of players. Keeps any valid existing picks. */
export function autoLineup(pool: RosterPlayer[], keep: Lineup = {}): Lineup {
  const used = new Set<string>();
  const out: Lineup = {};
  const byKey = new Map(pool.map((p) => [p.key, p]));
  for (const { slot } of LINEUP_SLOTS) {
    const k = keep[slot];
    const p = k ? byKey.get(k) : undefined;
    if (p && !p.injured && SLOT_POSITIONS[slot].includes(p.pos) && !used.has(p.key)) {
      out[slot] = p.key;
      used.add(p.key);
    }
  }
  // Fill primary-position slots first so e.g. a center isn't burned at guard.
  for (const pass of [0, 1]) {
    for (const { slot, pos } of LINEUP_SLOTS) {
      if (out[slot]) continue;
      const eligible = pass === 0 ? [pos[0]] : pos;
      const best = pool
        .filter((p) => !p.injured && !used.has(p.key) && (eligible as readonly Position[]).includes(p.pos))
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (best) {
        out[slot] = best.key;
        used.add(best.key);
      }
    }
  }
  return out;
}

/** Pick a 53-man roster: lineup starters, then needed backups per position, then best remaining. */
export function autoRoster(pool: RosterPlayer[], lineup: Lineup): string[] {
  const chosen = new Set<string>(Object.values(lineup).filter(Boolean) as string[]);
  const backupNeeds: Partial<Record<Position, number>> = {
    QB: 1, RB: 2, WR: 2, TE: 1, OT: 2, OG: 1, C: 1, DE: 2, DT: 1, OLB: 1, MLB: 1, CB: 2, FS: 1, SS: 1,
  };
  const rest = pool.filter((p) => !chosen.has(p.key)).sort((a, b) => b.ovr - a.ovr);
  for (const [pos, n] of Object.entries(backupNeeds) as [Position, number][]) {
    for (const p of rest.filter((x) => x.pos === pos).slice(0, n)) {
      if (chosen.size < ROSTER_MAX) chosen.add(p.key);
    }
  }
  for (const p of rest) {
    if (chosen.size >= ROSTER_MAX) break;
    chosen.add(p.key);
  }
  return [...chosen];
}

export function chemistryFor(starters: RosterPlayer[]) {
  const counts = new Map<string, number>();
  for (const p of starters) if (p.franchiseId) counts.set(p.franchiseId, (counts.get(p.franchiseId) ?? 0) + 1);
  const result: { franchiseId: string; count: number; boost: number }[] = [];
  for (const [franchiseId, count] of counts) {
    let boost = 0;
    for (const t of CHEMISTRY_TIERS) if (count >= t.count) boost = t.boost;
    if (boost > 0) result.push({ franchiseId, count, boost });
  }
  return result.sort((a, b) => b.count - a.count);
}

function avg(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/** Build the team that takes the field: starters (with chemistry applied), replacements for holes, and the bench. */
export function buildTeamSheet(
  meta: { name: string; abbr: string; color: string },
  roster: RosterPlayer[],
  lineup: Lineup,
): TeamSheet {
  const byKey = new Map(roster.map((p) => [p.key, p]));
  const starters = {} as Record<Slot, RosterPlayer>;
  const used = new Set<string>();
  // Injured or missing starters are replaced by the best healthy backup.
  const effective = autoLineup(roster, lineup);
  for (const { slot, pos } of LINEUP_SLOTS) {
    const key = effective[slot];
    const p = key ? byKey.get(key) : undefined;
    if (p) {
      starters[slot] = p;
      used.add(p.key);
    } else {
      starters[slot] = replacementPlayer(pos[0], slot);
    }
  }
  const chem = chemistryFor(Object.values(starters).filter((p) => !p.replacement));
  const boostBy = new Map(chem.map((c) => [c.franchiseId, c.boost]));
  for (const slot of Object.keys(starters) as Slot[]) {
    const p = starters[slot];
    const b = boostBy.get(p.franchiseId) ?? 0;
    if (b) {
      const attrs = { ...p.attrs };
      for (const a of ATTRS) attrs[a] = clamp99(attrs[a] + b);
      starters[slot] = { ...p, attrs, ovr: p.ovr + b };
    }
  }
  const bench = roster.filter((p) => !used.has(p.key) && !p.injured);
  const off = avg(OFFENSE_SLOTS.map((s) => starters[s].ovr));
  const def = avg(DEFENSE_SLOTS.map((s) => starters[s].ovr));
  const st = avg([starters.K.ovr, starters.P.ovr]);
  return {
    ...meta,
    starters,
    bench,
    chemistry: chem,
    ratings: {
      offense: Math.round(off),
      defense: Math.round(def),
      special: Math.round(st),
      overall: Math.round(off * 0.47 + def * 0.45 + st * 0.08),
    },
  };
}

export function cardsToRoster(owned: { id: string; cardId: string; injuryWeeks?: number }[]): RosterPlayer[] {
  return owned.map((o) => rosterPlayerFromCard(o.id, getCard(o.cardId), (o.injuryWeeks ?? 0) > 0));
}
