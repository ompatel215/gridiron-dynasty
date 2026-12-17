// The card catalog is generated from a fixed seed, so it is the same everywhere
// and needs no database. Owned cards reference catalog ids.
import { tierForOvr, type Tier } from "./config";
import { FRANCHISES } from "./franchises";
import { FIRST_NAMES, LAST_NAMES } from "./names";
import { ATTRS, OVR_WEIGHTS, computeOverall, type Attr, type Attributes, type Position } from "./positions";
import { clamp, mulberry32, normal, pick, randInt, type Rng } from "./rng";
import { cardValue } from "./value";

export const CATALOG_SEED = 20261217;

import type { Program } from "./config";
export { PROGRAM_LABEL, type Program } from "./config";

export interface Player {
  id: string;
  first: string;
  last: string;
  pos: Position;
  franchiseId: string;
  jersey: number;
  archetype: string;
}

export interface Card {
  id: string;
  playerId: string;
  name: string;
  pos: Position;
  franchiseId: string;
  jersey: number;
  archetype: string;
  program: Program;
  tier: Tier;
  ovr: number;
  attrs: Attributes;
  value: number;
}

// Typical (non-key) attribute values per position for a ~75 OVR player.
const DEFAULTS: Partial<Record<Attr, number>> = {
  SPD: 72, ACC: 74, AGI: 70, STR: 65, AWR: 70, STA: 85, TGH: 85,
  THP: 30, THA: 25, CAR: 45, BTK: 40, CTH: 40, RTE: 30,
  RBK: 35, PBK: 35, TAK: 40, PRS: 30, BSH: 35, MCV: 30, ZCV: 35, KPW: 25, KAC: 20,
};
const POS_DEFAULTS: Partial<Record<Position, Partial<Record<Attr, number>>>> = {
  QB: { SPD: 70, STR: 60, CAR: 60, TAK: 20 },
  RB: { STR: 68, CTH: 62, RTE: 45, RBK: 35, PBK: 45, TAK: 30 },
  FB: { SPD: 66, ACC: 70, CTH: 58, TAK: 40 },
  WR: { STR: 55, CAR: 70, BTK: 55, TAK: 30 },
  TE: { ACC: 72, CAR: 68, BTK: 62, TAK: 35 },
  OT: { SPD: 50, ACC: 58, AGI: 55, CTH: 15, TAK: 25 },
  OG: { SPD: 48, ACC: 55, AGI: 50, CTH: 15, TAK: 25 },
  C: { SPD: 47, ACC: 55, AGI: 50, CTH: 15, TAK: 25 },
  DE: { AGI: 68, AWR: 68 },
  DT: { SPD: 60, AGI: 58, AWR: 66 },
  OLB: { STR: 70, MCV: 50 },
  MLB: { STR: 72, MCV: 50, PRS: 50, ACC: 74 },
  CB: { STR: 52, CTH: 60, TAK: 55 },
  FS: { STR: 58, CTH: 55, AGI: 74 },
  SS: { STR: 65, CTH: 50, ACC: 76, AGI: 72 },
  K: { SPD: 50, ACC: 52, AGI: 50, STR: 45, TAK: 20, STA: 90 },
  P: { SPD: 50, ACC: 52, AGI: 50, STR: 45, TAK: 20, STA: 90 },
};

const ARCHETYPES: Record<Position, { name: string; tweak: Partial<Record<Attr, number>> }[]> = {
  QB: [
    { name: "Field General", tweak: { AWR: 5, THA: 3, THP: -3, SPD: -8 } },
    { name: "Gunslinger", tweak: { THP: 7, THA: -3, AWR: -1 } },
    { name: "Scrambler", tweak: { SPD: 16, ACC: 12, AGI: 10, THA: -3, AWR: -1 } },
  ],
  RB: [
    { name: "Elusive Back", tweak: { AGI: 6, SPD: 3, BTK: -4, STR: -6 } },
    { name: "Power Back", tweak: { BTK: 6, STR: 10, SPD: -4, AGI: -4 } },
    { name: "Receiving Back", tweak: { CTH: 16, RTE: 15, BTK: -4 } },
  ],
  FB: [{ name: "Blocking", tweak: { RBK: 4 } }, { name: "Utility", tweak: { CTH: 10, CAR: 8, RBK: -4 } }],
  WR: [
    { name: "Deep Threat", tweak: { SPD: 5, ACC: 3, RTE: -4 } },
    { name: "Route Runner", tweak: { RTE: 5, AGI: 4, SPD: -3 } },
    { name: "Physical", tweak: { STR: 15, CTH: 3, BTK: 10, SPD: -4 } },
  ],
  TE: [
    { name: "Vertical Threat", tweak: { SPD: 5, CTH: 3, RBK: -6 } },
    { name: "Possession", tweak: { CTH: 4, RTE: 3, SPD: -3 } },
    { name: "Blocking", tweak: { RBK: 6, PBK: 6, CTH: -5, SPD: -5 } },
  ],
  OT: [{ name: "Pass Protector", tweak: { PBK: 4, RBK: -3 } }, { name: "Power", tweak: { RBK: 4, STR: 3, PBK: -3 } }, { name: "Agile", tweak: { AGI: 8, SPD: 5, STR: -3 } }],
  OG: [{ name: "Pass Protector", tweak: { PBK: 4, RBK: -3 } }, { name: "Power", tweak: { RBK: 4, STR: 3, PBK: -3 } }],
  C: [{ name: "Pass Protector", tweak: { PBK: 4, RBK: -3 } }, { name: "Power", tweak: { RBK: 4, STR: 3, PBK: -3 } }],
  DE: [
    { name: "Speed Rusher", tweak: { SPD: 6, ACC: 5, PRS: 3, STR: -6, BSH: -4 } },
    { name: "Power Rusher", tweak: { STR: 6, BSH: 3, SPD: -5 } },
    { name: "Run Stopper", tweak: { BSH: 5, TAK: 5, PRS: -5 } },
  ],
  DT: [{ name: "Run Stopper", tweak: { BSH: 4, STR: 3, PRS: -4 } }, { name: "Interior Rusher", tweak: { PRS: 5, ACC: 6, BSH: -3 } }],
  OLB: [
    { name: "Pass Rusher", tweak: { PRS: 8, ZCV: -6 } },
    { name: "Coverage", tweak: { ZCV: 7, MCV: 8, PRS: -6 } },
    { name: "Run Stopper", tweak: { TAK: 4, BSH: 5, ZCV: -4 } },
  ],
  MLB: [{ name: "Field General", tweak: { AWR: 5, ZCV: 3, SPD: -3 } }, { name: "Run Stopper", tweak: { TAK: 4, BSH: 4, ZCV: -4 } }, { name: "Sideline-to-Sideline", tweak: { SPD: 7, ACC: 5, BSH: -4 } }],
  CB: [{ name: "Man to Man", tweak: { MCV: 5, ZCV: -4 } }, { name: "Zone", tweak: { ZCV: 5, MCV: -3, AWR: 4 } }, { name: "Slot", tweak: { AGI: 6, ACC: 4, STR: -6, SPD: -2 } }],
  FS: [{ name: "Centerfielder", tweak: { ZCV: 4, SPD: 3, TAK: -4 } }, { name: "Hybrid", tweak: { TAK: 5, MCV: 3, ZCV: -3 } }],
  SS: [{ name: "Box Safety", tweak: { TAK: 5, STR: 5, ZCV: -4 } }, { name: "Coverage", tweak: { ZCV: 4, MCV: 4, TAK: -3 } }],
  K: [{ name: "Accurate", tweak: { KAC: 4, KPW: -3 } }, { name: "Power", tweak: { KPW: 4, KAC: -3 } }],
  P: [{ name: "Accurate", tweak: { KAC: 4, KPW: -3 } }, { name: "Power", tweak: { KPW: 4, KAC: -3 } }],
};

const ROSTER_TEMPLATE: [Position, number][] = [
  ["QB", 3], ["RB", 3], ["FB", 1], ["WR", 6], ["TE", 3], ["OT", 4], ["OG", 4], ["C", 2],
  ["DE", 4], ["DT", 4], ["OLB", 4], ["MLB", 2], ["CB", 5], ["FS", 2], ["SS", 2], ["K", 1], ["P", 1],
];
// How many at each position count as "starters" on a CPU depth chart.
const STARTERS: Partial<Record<Position, number>> = {
  QB: 1, RB: 1, FB: 1, WR: 4, TE: 1, OT: 2, OG: 2, C: 1, DE: 2, DT: 2, OLB: 2, MLB: 1, CB: 3, FS: 1, SS: 1, K: 1, P: 1,
};

function genAttributes(r: Rng, pos: Position, target: number, tweak: Partial<Record<Attr, number>>): Attributes {
  const keys = OVR_WEIGHTS[pos];
  const a = {} as Attributes;
  for (const k of ATTRS) {
    if (keys[k] !== undefined) {
      a[k] = target + normal(r, 0, 3.5);
    } else {
      const base = POS_DEFAULTS[pos]?.[k] ?? DEFAULTS[k] ?? 40;
      a[k] = base + (target - 75) * 0.35 + normal(r, 0, 4);
    }
    a[k] += tweak[k] ?? 0;
  }
  a.STA = 70 + r() * 25 + (target - 75) * 0.2;
  a.TGH = 68 + r() * 28;
  // Nudge key attributes until the computed OVR hits the target.
  for (let i = 0; i < 6; i++) {
    const cur = computeOverall(pos, roundAll(a));
    const diff = target - cur;
    if (diff === 0) break;
    for (const k of Object.keys(keys) as Attr[]) a[k] += diff;
  }
  return roundAll(a);
}

function roundAll(a: Attributes): Attributes {
  const out = {} as Attributes;
  for (const k of ATTRS) out[k] = clamp(Math.round(a[k]), 12, 99);
  return out;
}

function makeCard(player: Player, program: Program, attrs: Attributes): Card {
  const ovr = computeOverall(player.pos, attrs);
  let tier = tierForOvr(ovr);
  if (program !== "legends" && program !== "primetime" && tier === "legend") tier = "elite";
  return {
    id: `${player.id}-${program}`,
    playerId: player.id,
    name: `${player.first} ${player.last}`,
    pos: player.pos,
    franchiseId: player.franchiseId,
    jersey: player.jersey,
    archetype: player.archetype,
    program,
    tier,
    ovr,
    attrs,
    value: cardValue(player.pos, tier, ovr, attrs),
  };
}

function jerseyFor(r: Rng, pos: Position): number {
  const ranges: Record<Position, [number, number]> = {
    QB: [1, 19], RB: [20, 39], FB: [30, 49], WR: [10, 19], TE: [80, 89], OT: [60, 79], OG: [60, 79], C: [50, 69],
    DE: [90, 99], DT: [90, 99], OLB: [40, 59], MLB: [40, 59], CB: [20, 39], FS: [20, 39], SS: [20, 39], K: [1, 9], P: [1, 9],
  };
  const [lo, hi] = ranges[pos];
  return randInt(r, lo, hi);
}

function buildCatalog() {
  const r = mulberry32(CATALOG_SEED);
  const players: Player[] = [];
  const cards: Card[] = [];
  const usedNames = new Set<string>();
  const newName = () => {
    for (;;) {
      const f = pick(r, FIRST_NAMES);
      const l = pick(r, LAST_NAMES);
      if (!usedNames.has(f + l)) {
        usedNames.add(f + l);
        return [f, l] as const;
      }
    }
  };
  let pid = 0;

  for (const fr of FRANCHISES) {
    const teamStrength = 70 + r() * 12; // average starter OVR
    for (const [pos, count] of ROSTER_TEMPLATE) {
      const starters = STARTERS[pos] ?? 1;
      for (let i = 0; i < count; i++) {
        const isStarter = i < starters;
        let target = isStarter ? teamStrength + normal(r, 0, 5) : teamStrength - 12 + normal(r, 0, 5);
        if (isStarter && r() < 0.1) target += 8 + r() * 5; // team stars
        target = clamp(Math.round(target), 52, 91);
        const [first, last] = newName();
        const arch = pick(r, ARCHETYPES[pos]);
        const player: Player = {
          id: `p${(pid++).toString().padStart(4, "0")}`,
          first, last, pos, franchiseId: fr.id, jersey: jerseyFor(r, pos), archetype: arch.name,
        };
        players.push(player);
        const base = genAttributes(r, pos, target, arch.tweak);
        cards.push(makeCard(player, "base", base));

        // Special program versions of the same player.
        if (target >= 78 && r() < 0.35) {
          const boost = 5 + Math.floor(r() * 5);
          cards.push(makeCard(player, "primetime", genAttributes(r, pos, Math.min(96, target + boost), arch.tweak)));
        }
        if (target <= 72 && !isStarter && r() < 0.12) {
          cards.push(makeCard(player, "rising", genAttributes(r, pos, target + 10 + Math.floor(r() * 6), arch.tweak)));
        }
      }
    }
  }

  // Practice squad: extra bronze depth so low-end packs have variety.
  const psPositions: Position[] = ["QB", "RB", "WR", "WR", "TE", "OT", "OG", "DE", "DT", "OLB", "CB", "CB", "FS", "SS", "C", "MLB", "K", "P", "FB"];
  for (const fr of FRANCHISES) {
    for (let i = 0; i < 10; i++) {
      const pos = psPositions[Math.floor(r() * psPositions.length)];
      const [first, last] = newName();
      const arch = pick(r, ARCHETYPES[pos]);
      const player: Player = {
        id: `p${(pid++).toString().padStart(4, "0")}`,
        first, last, pos, franchiseId: fr.id, jersey: jerseyFor(r, pos), archetype: arch.name,
      };
      players.push(player);
      cards.push(makeCard(player, "base", genAttributes(r, pos, 52 + Math.floor(r() * 12), arch.tweak)));
    }
  }

  // Legends: retired greats tied to a franchise, always Legend tier.
  const legendPositions: Position[] = ["QB", "QB", "RB", "RB", "WR", "WR", "WR", "TE", "OT", "OG", "C", "DE", "DE", "DT", "OLB", "MLB", "MLB", "CB", "CB", "FS", "SS", "K"];
  for (let i = 0; i < 40; i++) {
    const pos = legendPositions[i % legendPositions.length];
    const fr = FRANCHISES[Math.floor(r() * FRANCHISES.length)];
    const [first, last] = newName();
    const arch = pick(r, ARCHETYPES[pos]);
    const player: Player = {
      id: `L${i.toString().padStart(3, "0")}`,
      first, last, pos, franchiseId: fr.id, jersey: jerseyFor(r, pos), archetype: arch.name,
    };
    players.push(player);
    cards.push(makeCard(player, "legends", genAttributes(r, pos, 92 + Math.floor(r() * 7), arch.tweak)));
  }

  return { players, cards };
}

const built = buildCatalog();
export const PLAYERS = built.players;
export const CARDS = built.cards;
export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const CARDS_BY_TIER: Record<Tier, Card[]> = {
  bronze: [], silver: [], gold: [], elite: [], legend: [],
};
for (const c of CARDS) CARDS_BY_TIER[c.tier].push(c);

export function getCard(id: string): Card {
  const c = CARD_BY_ID[id];
  if (!c) throw new Error(`Unknown card ${id}`);
  return c;
}

/** CPU team: the franchise's base cards. */
export function franchiseCards(franchiseId: string): Card[] {
  return CARDS.filter((c) => c.franchiseId === franchiseId && c.program === "base");
}
