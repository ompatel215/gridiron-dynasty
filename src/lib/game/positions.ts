export const POSITIONS = [
  "QB", "RB", "FB", "WR", "TE", "OT", "OG", "C",
  "DE", "DT", "OLB", "MLB", "CB", "FS", "SS", "K", "P",
] as const;
export type Position = (typeof POSITIONS)[number];

export const POSITION_NAMES: Record<Position, string> = {
  QB: "Quarterback", RB: "Running Back", FB: "Fullback", WR: "Wide Receiver", TE: "Tight End",
  OT: "Offensive Tackle", OG: "Offensive Guard", C: "Center",
  DE: "Defensive End", DT: "Defensive Tackle", OLB: "Outside Linebacker", MLB: "Middle Linebacker",
  CB: "Cornerback", FS: "Free Safety", SS: "Strong Safety", K: "Kicker", P: "Punter",
};

export const ATTRS = [
  "SPD", "ACC", "AGI", "STR", "AWR", "STA", "TGH",
  "THP", "THA", "CAR", "BTK", "CTH", "RTE",
  "RBK", "PBK", "TAK", "PRS", "BSH", "MCV", "ZCV",
  "KPW", "KAC",
] as const;
export type Attr = (typeof ATTRS)[number];
export type Attributes = Record<Attr, number>;

export const ATTR_NAMES: Record<Attr, string> = {
  SPD: "Speed", ACC: "Acceleration", AGI: "Agility", STR: "Strength", AWR: "Awareness",
  STA: "Stamina", TGH: "Toughness", THP: "Throw Power", THA: "Throw Accuracy", CAR: "Carrying",
  BTK: "Break Tackle", CTH: "Catching", RTE: "Route Running", RBK: "Run Block", PBK: "Pass Block",
  TAK: "Tackle", PRS: "Pass Rush", BSH: "Block Shedding", MCV: "Man Coverage", ZCV: "Zone Coverage",
  KPW: "Kick Power", KAC: "Kick Accuracy",
};

/**
 * Weights used to compute a card's overall rating from its attributes.
 * Same table drives card value, so speed-heavy positions price speed highly.
 */
export const OVR_WEIGHTS: Record<Position, Partial<Record<Attr, number>>> = {
  QB: { THA: 4, THP: 2.5, AWR: 3, SPD: 0.6, AGI: 0.4 },
  RB: { SPD: 3, ACC: 2, AGI: 2, BTK: 2, CAR: 1.5, CTH: 0.6, AWR: 0.8, STR: 0.5 },
  FB: { RBK: 3, STR: 2, BTK: 1, CAR: 1, CTH: 0.8, AWR: 1 },
  WR: { SPD: 3, CTH: 3, RTE: 3, ACC: 1.5, AGI: 1, AWR: 0.8 },
  TE: { CTH: 2.5, RTE: 1.5, RBK: 2, PBK: 0.8, STR: 1.2, SPD: 1.5, AWR: 0.8 },
  OT: { PBK: 3.5, RBK: 2.5, STR: 2, AWR: 1, AGI: 0.6 },
  OG: { RBK: 3.5, PBK: 2.5, STR: 2.5, AWR: 1 },
  C: { RBK: 3, PBK: 3, STR: 2, AWR: 1.6 },
  DE: { PRS: 3.5, BSH: 2, SPD: 2, ACC: 1.5, STR: 1.5, TAK: 1.2 },
  DT: { BSH: 3.2, STR: 3, PRS: 2, TAK: 1.5, ACC: 0.8 },
  OLB: { TAK: 2.5, SPD: 2, PRS: 1.6, BSH: 1.5, ZCV: 1.2, AWR: 1.2, ACC: 1 },
  MLB: { TAK: 3, AWR: 2.5, BSH: 2, ZCV: 1.5, SPD: 1.2, STR: 0.8 },
  CB: { MCV: 3, ZCV: 2.2, SPD: 3, ACC: 1.5, AGI: 1.4, AWR: 0.8, TAK: 0.5 },
  FS: { ZCV: 3, SPD: 2.5, AWR: 2, MCV: 1.2, TAK: 1.2, ACC: 1 },
  SS: { TAK: 2.5, ZCV: 2.2, SPD: 2, AWR: 2, MCV: 1, STR: 0.8 },
  K: { KPW: 3, KAC: 3.5, AWR: 0.3 },
  P: { KPW: 3.5, KAC: 3, AWR: 0.3 },
};

/** "Premium" attributes per position: being far above tier average here raises card value most. */
export const PREMIUM_ATTRS: Record<Position, Attr[]> = {
  QB: ["THA", "THP", "SPD"],
  RB: ["SPD", "ACC", "BTK"],
  FB: ["RBK", "STR"],
  WR: ["SPD", "RTE", "CTH"],
  TE: ["SPD", "CTH"],
  OT: ["PBK", "STR"],
  OG: ["RBK", "STR"],
  C: ["PBK", "RBK"],
  DE: ["SPD", "PRS", "ACC"],
  DT: ["STR", "BSH", "PRS"],
  OLB: ["SPD", "PRS", "TAK"],
  MLB: ["SPD", "TAK", "AWR"],
  CB: ["SPD", "MCV", "ACC"],
  FS: ["SPD", "ZCV"],
  SS: ["SPD", "TAK", "ZCV"],
  K: ["KAC", "KPW"],
  P: ["KPW", "KAC"],
};

export function computeOverall(pos: Position, a: Attributes): number {
  const w = OVR_WEIGHTS[pos];
  let sum = 0;
  let tw = 0;
  for (const [k, v] of Object.entries(w) as [Attr, number][]) {
    sum += a[k] * v;
    tw += v;
  }
  return Math.round(sum / tw);
}

/** Lineup slots. Offense lists 13 skill/line slots; the sim picks 11 per play by formation. */
export const LINEUP_SLOTS = [
  { slot: "QB", pos: ["QB"] },
  { slot: "RB", pos: ["RB"] },
  { slot: "FB", pos: ["FB", "RB", "TE"] },
  { slot: "WR1", pos: ["WR"] },
  { slot: "WR2", pos: ["WR"] },
  { slot: "WR3", pos: ["WR"] },
  { slot: "WR4", pos: ["WR"] },
  { slot: "TE", pos: ["TE"] },
  { slot: "LT", pos: ["OT"] },
  { slot: "LG", pos: ["OG", "C"] },
  { slot: "C", pos: ["C", "OG"] },
  { slot: "RG", pos: ["OG", "C"] },
  { slot: "RT", pos: ["OT"] },
  { slot: "LE", pos: ["DE"] },
  { slot: "DT1", pos: ["DT"] },
  { slot: "DT2", pos: ["DT"] },
  { slot: "RE", pos: ["DE"] },
  { slot: "LOLB", pos: ["OLB"] },
  { slot: "MLB", pos: ["MLB"] },
  { slot: "ROLB", pos: ["OLB"] },
  { slot: "CB1", pos: ["CB"] },
  { slot: "CB2", pos: ["CB"] },
  { slot: "CB3", pos: ["CB"] },
  { slot: "FS", pos: ["FS", "SS"] },
  { slot: "SS", pos: ["SS", "FS"] },
  { slot: "K", pos: ["K"] },
  { slot: "P", pos: ["P", "K"] },
] as const satisfies readonly { slot: string; pos: readonly Position[] }[];

export type Slot = (typeof LINEUP_SLOTS)[number]["slot"];
export const SLOT_POSITIONS = Object.fromEntries(LINEUP_SLOTS.map((s) => [s.slot, s.pos])) as unknown as Record<Slot, readonly Position[]>;
export const OFFENSE_SLOTS: Slot[] = ["QB", "RB", "FB", "WR1", "WR2", "WR3", "WR4", "TE", "LT", "LG", "C", "RG", "RT"];
export const DEFENSE_SLOTS: Slot[] = ["LE", "DT1", "DT2", "RE", "LOLB", "MLB", "ROLB", "CB1", "CB2", "CB3", "FS", "SS"];
export const ST_SLOTS: Slot[] = ["K", "P"];

export const ROSTER_MAX = 53;
