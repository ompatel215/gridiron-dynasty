// Play-by-play football simulation.
//
// Every snap pits specific players against each other: the offensive line's
// blocking against the pass rush, each receiver against the defender covering
// him, the runner against the run defense. A team with a great offense and a
// weak defense therefore plays very differently from a balanced team with the
// same overall rating. Results are random but tilt toward the better matchup.
import type { RosterPlayer, TeamSheet } from "../lineup";
import { replacementPlayer } from "../lineup";
import { SLOT_POSITIONS, type Attr, type Position, type Slot } from "../positions";
import { chance, clamp, mulberry32, normal, randInt, weightedPick, type Rng } from "../rng";

export type Side = "home" | "away";

export interface PlayerLine {
  name: string;
  pos: Position;
  team: Side;
  cardId: string;
  passAtt?: number; passCmp?: number; passYds?: number; passTd?: number; passInt?: number; sacked?: number;
  rushAtt?: number; rushYds?: number; rushTd?: number; fumLost?: number;
  tgt?: number; rec?: number; recYds?: number; recTd?: number;
  tkl?: number; sck?: number; defInt?: number; pd?: number; ff?: number;
  fgm?: number; fga?: number; xpm?: number; xpa?: number; fgLong?: number;
  punts?: number; puntYds?: number;
  snaps?: number;
}

export interface PlayEvent {
  q: number;
  clock: string;
  offense: Side;
  down?: number;
  dist?: number;
  spot?: string;
  text: string;
  kind: "play" | "score" | "turnover" | "info" | "injury";
  home: number;
  away: number;
}

export interface DriveSummary {
  offense: Side;
  q: number;
  start: string;
  plays: number;
  yards: number;
  time: string;
  result: string;
  home: number;
  away: number;
}

export interface Injury {
  key: string;
  name: string;
  team: Side;
  weeks: number;
  note: string;
}

export interface GameResult {
  home: { name: string; abbr: string; color: string; score: number; quarters: number[] };
  away: { name: string; abbr: string; color: string; score: number; quarters: number[] };
  overtime: boolean;
  plays: PlayEvent[];
  drives: DriveSummary[];
  players: Record<string, PlayerLine>;
  injuries: Injury[];
  teamStats: Record<Side, { yards: number; passYds: number; rushYds: number; turnovers: number; firstDowns: number; plays: number; top: number }>;
}

export interface SimOptions {
  seed?: number;
  allowTie?: boolean; // false for playoffs
  injuries?: boolean;
}

const QUARTER = 900;

/**
 * Tuning knobs for how much ratings matter.
 * COMPRESS < 1 shrinks attribute differences (lower = more upsets).
 * FORM_SD is each team's random "game day" swing, in attribute points.
 */
export const SIM_TUNING = { COMPRESS: 0.36, FORM_SD: 2.5, BLOWOUT_MARGIN: 14, TRAILING_BOOST: 3.5, LEADING_PENALTY: 2 };

// ---------------------------------------------------------------------------
// On-field state for one team

interface Live {
  side: Side;
  form: number;
  center: number; // average rating of both teams: attributes are judged relative to it
  boost: number; // game-state adjustment (prevent defense / conservative play when the score is lopsided)
  sheet: TeamSheet;
  energy: Map<string, number>;
  out: Set<string>; // injured during this game
  slotPlayer: Map<Slot, RosterPlayer>;
}

function makeLive(side: Side, sheet: TeamSheet, form: number, center: number): Live {
  const energy = new Map<string, number>();
  for (const p of [...Object.values(sheet.starters), ...sheet.bench]) energy.set(p.key, 100);
  return { side, form, center, boost: 0, sheet, energy, out: new Set(), slotPlayer: new Map(Object.entries(sheet.starters) as [Slot, RosterPlayer][]) };
}

const DRAIN: Partial<Record<Position, number>> = {
  QB: 0.3, RB: 3.2, FB: 2, WR: 1.8, TE: 1.8, OT: 0.9, OG: 0.9, C: 0.9,
  DE: 2.6, DT: 2.8, OLB: 1.9, MLB: 1.6, CB: 1.5, FS: 1.3, SS: 1.4, K: 0, P: 0,
};
const ROTATES: Position[] = ["RB", "WR", "TE", "DE", "DT", "OLB", "CB"];

/** Who plays this slot on this snap, accounting for injuries and fatigue rotation. */
function onField(t: Live, slot: Slot): RosterPlayer {
  let p = t.slotPlayer.get(slot)!;
  if (t.out.has(p.key)) {
    p = bestBackup(t, slot) ?? replacementPlayer(SLOT_POSITIONS[slot][0], slot);
    t.slotPlayer.set(slot, p);
    if (!t.energy.has(p.key)) t.energy.set(p.key, 100);
  }
  if (ROTATES.includes(p.pos) && (t.energy.get(p.key) ?? 100) < 58) {
    const b = bestBackup(t, slot);
    if (b && (t.energy.get(b.key) ?? 100) > 85 && b.ovr >= p.ovr - 15) return b;
  }
  return p;
}

function bestBackup(t: Live, slot: Slot): RosterPlayer | undefined {
  const starting = new Set([...t.slotPlayer.values()].map((p) => p.key));
  const allowed = SLOT_POSITIONS[slot];
  return t.sheet.bench
    .filter((p) => !t.out.has(p.key) && !starting.has(p.key) && allowed.includes(p.pos))
    .sort((a, b) => b.ovr - a.ovr)[0];
}

/** Attribute value after rating compression, game-day form and fatigue. */
function at(t: Live, p: RosterPlayer, a: Attr): number {
  const e = t.energy.get(p.key) ?? 100;
  // Only the gap between the two teams matters: two weak teams play like two average teams.
  const v = 75 + (p.attrs[a] - t.center) * SIM_TUNING.COMPRESS + t.form + t.boost;
  return v * (0.9 + 0.1 * (e / 100));
}

function tire(t: Live, players: RosterPlayer[]) {
  const playing = new Set(players.map((p) => p.key));
  for (const p of players) {
    const drain = (DRAIN[p.pos] ?? 1) * ((112 - p.attrs.STA) / 40);
    t.energy.set(p.key, Math.max(20, (t.energy.get(p.key) ?? 100) - drain));
  }
  for (const [k, e] of t.energy) if (!playing.has(k)) t.energy.set(k, Math.min(100, e + 2.2));
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

// ---------------------------------------------------------------------------

type Formation = "spread" | "base" | "heavy";

interface OffPersonnel {
  qb: RosterPlayer;
  rb: RosterPlayer;
  fb?: RosterPlayer;
  te?: RosterPlayer;
  wrs: RosterPlayer[];
  ol: RosterPlayer[];
}
interface DefPersonnel {
  dl: RosterPlayer[]; // LE, DT1, DT2, RE
  lbs: RosterPlayer[];
  cbs: RosterPlayer[];
  fs: RosterPlayer;
  ss: RosterPlayer;
}

function offPersonnel(t: Live, f: Formation): OffPersonnel {
  const wrSlots: Slot[] = f === "spread" ? ["WR1", "WR2", "WR3", "WR4"] : f === "base" ? ["WR1", "WR2", "WR3"] : ["WR1", "WR2"];
  return {
    qb: onField(t, "QB"),
    rb: onField(t, "RB"),
    fb: f === "heavy" ? onField(t, "FB") : undefined,
    te: f !== "spread" ? onField(t, "TE") : undefined,
    wrs: wrSlots.map((s) => onField(t, s)),
    ol: (["LT", "LG", "C", "RG", "RT"] as Slot[]).map((s) => onField(t, s)),
  };
}

function defPersonnel(t: Live, nickel: boolean): DefPersonnel {
  return {
    dl: (["LE", "DT1", "DT2", "RE"] as Slot[]).map((s) => onField(t, s)),
    lbs: (nickel ? ["LOLB", "MLB"] : ["LOLB", "MLB", "ROLB"] as Slot[]).map((s) => onField(t, s as Slot)),
    cbs: (nickel ? ["CB1", "CB2", "CB3"] : ["CB1", "CB2"] as Slot[]).map((s) => onField(t, s as Slot)),
    fs: onField(t, "FS"),
    ss: onField(t, "SS"),
  };
}

function offList(o: OffPersonnel) {
  return [o.qb, o.rb, ...(o.fb ? [o.fb] : []), ...(o.te ? [o.te] : []), ...o.wrs, ...o.ol];
}
function defList(d: DefPersonnel) {
  return [...d.dl, ...d.lbs, ...d.cbs, d.fs, d.ss];
}

// ---------------------------------------------------------------------------

export function simulateGame(homeSheet: TeamSheet, awaySheet: TeamSheet, opts: SimOptions = {}): GameResult {
  const r: Rng = mulberry32(opts.seed ?? Math.floor(Math.random() * 2 ** 32));
  const allowTie = opts.allowTie ?? true;
  const injuriesOn = opts.injuries ?? true;
  const center = (homeSheet.ratings.overall + awaySheet.ratings.overall) / 2 + 3; // starters' key attrs run a bit above team OVR
  const teams: Record<Side, Live> = {
    home: makeLive("home", homeSheet, normal(r, 0.6, SIM_TUNING.FORM_SD), center), // small home edge
    away: makeLive("away", awaySheet, normal(r, 0, SIM_TUNING.FORM_SD), center),
  };
  const score: Record<Side, number> = { home: 0, away: 0 };
  const quarters: Record<Side, number[]> = { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
  const plays: PlayEvent[] = [];
  const drives: DriveSummary[] = [];
  const players: Record<string, PlayerLine> = {};
  const injuries: Injury[] = [];
  const teamStats = {
    home: { yards: 0, passYds: 0, rushYds: 0, turnovers: 0, firstDowns: 0, plays: 0, top: 0 },
    away: { yards: 0, passYds: 0, rushYds: 0, turnovers: 0, firstDowns: 0, plays: 0, top: 0 },
  };

  let q = 1;
  let clock = QUARTER;
  let overtime = false;
  let gameOver = false;

  const other = (s: Side): Side => (s === "home" ? "away" : "home");
  const abbr = (s: Side) => teams[s].sheet.abbr;
  const fmtClock = () => `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`;
  // Ball position as yards from the offense's own goal line (0..100).
  const spotText = (off: Side, yl: number) => (yl === 50 ? "50" : yl < 50 ? `${abbr(off)} ${yl}` : `${abbr(other(off))} ${100 - yl}`);

  const line = (side: Side, p: RosterPlayer): PlayerLine => {
    if (!players[p.key]) players[p.key] = { name: p.name, pos: p.pos, team: side, cardId: p.cardId };
    return players[p.key];
  };
  const add = (pl: PlayerLine, k: keyof PlayerLine, v: number) => {
    (pl[k] as number | undefined) = ((pl[k] as number | undefined) ?? 0) + v;
  };
  const log = (e: Omit<PlayEvent, "q" | "clock" | "home" | "away">) =>
    plays.push({ ...e, q, clock: fmtClock(), home: score.home, away: score.away });

  const addScore = (s: Side, pts: number) => {
    score[s] += pts;
    const qi = Math.min(q, 4) - 1;
    if (q <= 4) quarters[s][qi] += pts;
    else {
      if (quarters[s].length < 5) {
        quarters.home.push(0);
        quarters.away.push(0);
      }
      quarters[s][4] += pts;
    }
  };

  const maybeInjure = (side: Side, p: RosterPlayer, mult = 1) => {
    if (!injuriesOn || p.replacement) return;
    const prob = 0.0032 * mult * ((112 - p.attrs.TGH) / 30);
    if (!chance(r, prob)) return;
    const weeks = weightedPick(r, [
      { item: 0, weight: 30 }, { item: 1, weight: 30 }, { item: 2, weight: 16 }, { item: 3, weight: 9 },
      { item: 4, weight: 6 }, { item: randInt(r, 5, 8), weight: 7 }, { item: 18, weight: 2 },
    ]);
    const note = pickNote(r, weeks);
    teams[side].out.add(p.key);
    injuries.push({ key: p.key, name: p.name, team: side, weeks, note });
    log({ offense: side, text: `Injury: ${p.name} (${abbr(side)}) is out for the game – ${note}${weeks ? `, expected out ${weeks >= 18 ? "for the season" : `${weeks} week${weeks > 1 ? "s" : ""}`}` : ""}.`, kind: "injury" });
  };

  // ---- clock --------------------------------------------------------------
  const runClock = (secs: number, off: Side) => {
    const used = Math.min(clock, secs);
    clock -= used;
    teamStats[off].top += used;
  };

  /** Called when clock hits 0. Returns true if a half / game boundary was crossed (possession change by kickoff). */
  const endPeriod = (): "continue" | "half" | "end" => {
    if (clock > 0) return "continue";
    if (overtime) {
      gameOver = true;
      return "end";
    }
    if (q === 2) {
      q = 3;
      clock = QUARTER;
      log({ offense: "home", text: "End of first half.", kind: "info" });
      return "half";
    }
    if (q === 4) {
      if (score.home === score.away) {
        overtime = true;
        q = 5;
        clock = allowTie ? 600 : QUARTER;
        log({ offense: "home", text: "End of regulation. Heading to overtime.", kind: "info" });
        return "half";
      }
      gameOver = true;
      return "end";
    }
    q += 1;
    clock = QUARTER;
    log({ offense: "home", text: `End of quarter ${q - 1}.`, kind: "info" });
    return "continue";
  };

  // ---- special teams --------------------------------------------------------
  const kickoff = (kicking: Side): number => {
    const ret = other(kicking);
    const k = onField(teams[kicking], "K");
    const touchback = chance(r, 0.55 + (k.attrs.KPW - 75) * 0.01);
    if (touchback) {
      log({ offense: ret, text: `${k.name} kicks off. Touchback, ${abbr(ret)} ball at the ${abbr(ret)} 35.`, kind: "play" });
      return 35;
    }
    const returner = onField(teams[ret], "WR3");
    if (chance(r, 0.006 + (returner.attrs.SPD - 85) * 0.0008)) {
      line(ret, returner);
      log({ offense: ret, text: `${k.name} kicks off. ${returner.name} returns it 100 yards for a TOUCHDOWN!`, kind: "score" });
      addScore(ret, 6);
      extraPoint(ret);
      return -1;
    }
    const yl = clamp(Math.round(normal(r, 28, 6) + (returner.attrs.SPD - 85) * 0.3), 10, 55);
    log({ offense: ret, text: `${k.name} kicks off. ${returner.name} returns it to the ${spotText(ret, yl)}.`, kind: "play" });
    runClock(randInt(r, 4, 7), ret);
    return yl;
  };

  const extraPoint = (s: Side) => {
    const k = onField(teams[s], "K");
    const kl = line(s, k);
    add(kl, "xpa", 1);
    const p = clamp(0.94 + (at(teams[s], k, "KAC") - 80) * 0.0035, 0.75, 0.995);
    if (chance(r, p)) {
      add(kl, "xpm", 1);
      addScore(s, 1);
      log({ offense: s, text: `${k.name} extra point is good.`, kind: "score" });
    } else {
      log({ offense: s, text: `${k.name} extra point is NO GOOD.`, kind: "play" });
    }
  };

  const fgProb = (k: RosterPlayer, t: Live, dist: number) => {
    const power = at(t, k, "KPW");
    const acc = at(t, k, "KAC");
    const range = 51 + (power - 80) * 0.45;
    let p = logistic((range - dist) / 4.2);
    p = p * clamp(0.92 + (acc - 80) * 0.004, 0.7, 1);
    return clamp(p, 0.01, 0.995);
  };

  // ---- a drive ---------------------------------------------------------------
  /** Runs a drive. Returns who receives next and where (or null when a kickoff follows). */
  const drive = (off: Side, startYl: number): { next: Side; yl: number | null } => {
    const def = other(off);
    const O = teams[off];
    const D = teams[def];
    let yl = startYl;
    let down = 1;
    let toGo = 10;
    let nPlays = 0;
    let gained = 0;
    const startClock = clock;
    const startQ = q;
    const startSpot = spotText(off, startYl);

    const finish = (result: string) => {
      const elapsed = startQ === q ? startClock - clock : startClock + (QUARTER - clock);
      drives.push({
        offense: off, q: startQ, start: startSpot, plays: nPlays, yards: gained,
        time: `${Math.floor(Math.max(0, elapsed) / 60)}:${String(Math.max(0, elapsed) % 60).padStart(2, "0")}`,
        result, home: score.home, away: score.away,
      });
    };

    for (;;) {
      if (gameOver) {
        finish("End of game");
        return { next: def, yl: null };
      }
      const period = clock <= 0 ? endPeriod() : "continue";
      if (period === "end") {
        finish("End of game");
        return { next: def, yl: null };
      }
      if (period === "half") {
        finish(q === 3 ? "End of half" : "End of regulation");
        return { next: def, yl: null };
      }

      const diff = score[off] - score[def];
      const late = q >= 4 && clock < 300;
      const urgent = (late && diff < 0) || (q === 2 && clock < 120);
      const kickerRangeDist = 100 - yl + 17;

      // 4th down decisions
      if (down === 4) {
        const k = onField(O, "K");
        const fgP = fgProb(k, O, kickerRangeDist);
        const mustGo = late && diff < 0 && (diff < -3 || fgP < 0.3);
        const goForIt = mustGo || (toGo <= 1 && yl >= 40 && chance(r, 0.55)) || (toGo <= 2 && yl >= 60 && yl < 97 && fgP < 0.5 && chance(r, 0.4));
        if (!goForIt) {
          if (fgP >= 0.6 || (late && diff >= -3 && diff <= 0 && fgP > 0.15)) {
            const kl = line(off, k);
            add(kl, "fga", 1);
            runClock(randInt(r, 4, 6), off);
            nPlays++;
            if (chance(r, fgP)) {
              add(kl, "fgm", 1);
              kl.fgLong = Math.max(kl.fgLong ?? 0, kickerRangeDist);
              addScore(off, 3);
              log({ offense: off, text: `${k.name} ${kickerRangeDist}-yard field goal is GOOD.`, kind: "score" });
              finish("Field goal");
              return { next: off, yl: null }; // off kicks
            }
            log({ offense: off, text: `${k.name} ${kickerRangeDist}-yard field goal is NO GOOD.`, kind: "play" });
            finish("Missed FG");
            return { next: def, yl: Math.max(20, 100 - (yl - 7)) };
          }
          // punt
          const p = onField(O, "P");
          const pl = line(off, p);
          const gross = Math.round(normal(r, 45 + (at(O, p, "KPW") - 80) * 0.35, 5));
          const landing = yl + gross;
          add(pl, "punts", 1);
          nPlays++;
          runClock(randInt(r, 6, 9), off);
          if (landing >= 100) {
            add(pl, "puntYds", 100 - yl - 20);
            log({ offense: off, text: `${p.name} punts ${100 - yl} yards into the end zone. Touchback.`, kind: "play" });
            finish("Punt");
            return { next: def, yl: 20 };
          }
          const retYds = Math.max(0, Math.round(normal(r, 8, 6)));
          const newYl = clamp(100 - landing + retYds, 1, 99);
          add(pl, "puntYds", gross);
          log({ offense: off, text: `${p.name} punts ${gross} yards. Returned ${retYds} yards to the ${spotText(def, newYl)}.`, kind: "play" });
          finish("Punt");
          return { next: def, yl: newYl };
        }
      }

      // Lopsided score: the leader plays conservatively / prevent defense, the trailer gets more room.
      const margin = score[off] - score[def];
      const lateish = q >= 3 || (q === 2 && clock < 300);
      O.boost = lateish && margin <= -SIM_TUNING.BLOWOUT_MARGIN ? SIM_TUNING.TRAILING_BOOST : lateish && margin >= SIM_TUNING.BLOWOUT_MARGIN ? -SIM_TUNING.LEADING_PENALTY : 0;
      D.boost = 0;

      // ---- choose a play --------------------------------------------------
      const passBias = clamp(
        0.52 + (toGo >= 8 ? 0.18 : 0) - (toGo <= 2 ? 0.25 : 0) + (urgent ? 0.25 : 0) - (late && diff > 0 ? 0.3 : 0),
        0.15, 0.92,
      );
      const isPass = chance(r, passBias);
      const formation: Formation = isPass
        ? weightedPick(r, [{ item: "spread", weight: 4 }, { item: "base", weight: 5 }, { item: "heavy", weight: 1 }])
        : weightedPick(r, [{ item: "spread", weight: 1 }, { item: "base", weight: 5 }, { item: "heavy", weight: 3 }]);
      const op = offPersonnel(O, formation);
      const dp = defPersonnel(D, op.wrs.length >= 3);
      const offOn = offList(op);
      const defOn = defList(dp);
      for (const p of offOn) add(line(off, p), "snaps", 1);
      for (const p of defOn) add(line(def, p), "snaps", 1);
      nPlays++;
      teamStats[off].plays++;
      const pre = { offense: off, down, dist: toGo, spot: spotText(off, yl) };

      let yards = 0;
      let clockStops = false;
      let turnover = false;
      let ballCarrier: RosterPlayer | undefined;
      let tackler: RosterPlayer | undefined;
      let text = "";

      const pickTackler = (pool: RosterPlayer[], attrW: Attr = "TAK") =>
        weightedPick(r, pool.map((p) => ({ item: p, weight: Math.pow(at(D, p, attrW), 2) })));

      if (isPass) {
        const qb = op.qb;
        const qbl = line(off, qb);
        const protection = avg(op.ol.map((p) => at(O, p, "PBK"))) * 0.85 + (op.te ? at(O, op.te, "PBK") * 0.05 : 0) + at(O, op.rb, "PBK") * 0.1;
        const rushers = [...dp.dl, ...(dp.lbs[0] ? [dp.lbs[0]] : [])];
        const rush = avg(dp.dl.map((p) => at(D, p, "PRS"))) * 0.7 + Math.max(...rushers.map((p) => at(D, p, "PRS"))) * 0.3;
        const sackP = clamp(0.045 * Math.exp((rush - protection) / 11), 0.015, 0.2) * (1 - (at(O, qb, "AWR") - 75) * 0.008);
        const scrambleP = clamp((at(O, qb, "SPD") - 72) * 0.006, 0, 0.12);

        if (chance(r, sackP)) {
          const sacker = weightedPick(r, rushers.map((p) => ({ item: p, weight: Math.pow(at(D, p, "PRS"), 3) })));
          yards = -randInt(r, 3, 10);
          add(qbl, "sacked", 1);
          add(line(def, sacker), "sck", 1);
          add(line(def, sacker), "tkl", 1);
          text = `${qb.name} SACKED by ${sacker.name} for a loss of ${-yards}.`;
          ballCarrier = qb;
          tackler = sacker;
          if (chance(r, 0.09)) {
            turnover = true;
            add(line(def, sacker), "ff", 1);
            add(qbl, "fumLost", 1);
            text += ` FUMBLE! Recovered by ${abbr(def)}.`;
          }
        } else if (chance(r, scrambleP)) {
          ballCarrier = qb;
          yards = Math.round(normal(r, 5 + (at(O, qb, "SPD") - 80) * 0.15, 4));
          if (chance(r, 0.04)) yards += Math.round(10 + r() * 25);
          tackler = pickTackler([...dp.lbs, dp.ss, dp.fs]);
          add(qbl, "rushAtt", 1);
          add(qbl, "rushYds", Math.min(yards, 100 - yl));
          text = `${qb.name} scrambles for ${yards} yard${Math.abs(yards) === 1 ? "" : "s"}.`;
          teamStats[off].rushYds += Math.min(yards, 100 - yl);
        } else {
          // Throw: pick a target. Better receivers draw more targets.
          const receivers = [...op.wrs, ...(op.te ? [op.te] : []), op.rb, ...(op.fb ? [op.fb] : [])];
          const coverFor = (rec: RosterPlayer): RosterPlayer => {
            const wi = op.wrs.indexOf(rec);
            if (wi >= 0 && wi < dp.cbs.length) return dp.cbs[wi];
            if (wi >= 0) return wi === dp.cbs.length ? dp.ss : dp.lbs[dp.lbs.length - 1];
            if (rec === op.te) return chance(r, 0.5) ? dp.ss : dp.lbs[Math.min(1, dp.lbs.length - 1)];
            return dp.lbs[0];
          };
          const recScore = (p: RosterPlayer) => (at(O, p, "CTH") + at(O, p, "RTE") + at(O, p, "SPD")) / 3;
          const target = weightedPick(r, receivers.map((p) => ({
            item: p,
            weight: Math.pow(recScore(p) / 60, 4) * (p === op.rb || p === op.fb ? 0.45 : p === op.te ? 0.8 : 1),
          })));
          const cov = coverFor(target);
          const tl = line(off, target);
          add(tl, "tgt", 1);
          add(qbl, "passAtt", 1);

          // Depth of throw
          const depth = weightedPick(r, [
            { item: "short", weight: 55 }, { item: "medium", weight: 31 + (at(O, qb, "THP") - 80) * 0.3 }, { item: "deep", weight: 14 + (at(O, qb, "THP") - 80) * 0.25 },
          ]);
          const air = depth === "short" ? randInt(r, -2, 8) : depth === "medium" ? randInt(r, 9, 19) : randInt(r, 20, 45);
          const covSkill = (at(D, cov, "MCV") + at(D, cov, "ZCV")) / 2 * 0.6 + at(D, cov, "SPD") * 0.25 + at(D, cov, "AWR") * 0.15;
          const recSkill = at(O, target, "RTE") * 0.4 + at(O, target, "SPD") * (depth === "deep" ? 0.4 : 0.25) + at(O, target, "AGI") * 0.15 + at(O, target, "CTH") * (depth === "deep" ? 0.05 : 0.2);
          const sep = recSkill - covSkill;
          const accNeed = depth === "short" ? 0 : depth === "medium" ? 0.55 : 1.25;
          const qbAcc = at(O, qb, "THA") * 0.75 + at(O, qb, "AWR") * 0.25;
          const pressure = (rush - protection) / 20;
          const cmpP = logistic(1.15 - accNeed + (qbAcc - 78) * 0.05 + sep * 0.045 + (at(O, target, "CTH") - 75) * 0.02 - pressure * 0.4);
          const intP = clamp(0.026 - (qbAcc - 78) * 0.0012 - sep * 0.0007 + (depth === "deep" ? 0.018 : 0) + pressure * 0.01, 0.005, 0.08);

          if (chance(r, intP)) {
            const picker = chance(r, 0.7) ? cov : chance(r, 0.6) ? dp.fs : dp.ss;
            add(qbl, "passInt", 1);
            add(line(def, picker), "defInt", 1);
            turnover = true;
            yards = air;
            text = `${qb.name} pass intended for ${target.name} is INTERCEPTED by ${picker.name}!`;
            // Pick six?
            if (chance(r, 0.06 + (at(D, picker, "SPD") - 85) * 0.004)) {
              runClock(randInt(r, 6, 12), off);
              log({ ...pre, text: text + ` He takes it all the way back for a TOUCHDOWN!`, kind: "score" });
              addScore(def, 6);
              teamStats[off].turnovers++;
              extraPoint(def);
              finish("Interception (TD)");
              return { next: def, yl: null };
            }
          } else if (chance(r, cmpP)) {
            const yacMean = 3 + (at(O, target, "SPD") - 80) * 0.12 + (at(O, target, "BTK") - 70) * 0.05 + (at(O, target, "AGI") - 80) * 0.05;
            let yac = Math.max(0, Math.round(normal(r, yacMean, 3)));
            // Breakaway chance after the catch
            if (chance(r, clamp(0.035 + (at(O, target, "SPD") - at(D, cov, "SPD")) * 0.004, 0.005, 0.1))) yac += randInt(r, 12, 55);
            yards = air + yac;
            ballCarrier = target;
            tackler = chance(r, 0.6) ? cov : pickTackler([dp.fs, dp.ss, ...dp.lbs]);
            add(qbl, "passCmp", 1);
            add(tl, "rec", 1);
            text = `${qb.name} pass ${depth} to ${target.name} for ${Math.min(yards, 100 - yl)} yard${yards === 1 ? "" : "s"}.`;
          } else {
            clockStops = true;
            if (chance(r, 0.3)) add(line(def, cov), "pd", 1);
            text = `${qb.name} pass ${depth} intended for ${target.name} is incomplete${chance(r, 0.3) ? `, broken up by ${cov.name}` : ""}.`;
          }
        }
      } else {
        // Run play
        const rb = formation === "heavy" && chance(r, 0.12) && op.fb ? op.fb : op.rb;
        ballCarrier = rb;
        const block =
          avg(op.ol.map((p) => at(O, p, "RBK"))) * 0.8 +
          (op.fb ? at(O, op.fb, "RBK") * 0.12 : op.te ? at(O, op.te, "RBK") * 0.08 : 0) +
          (op.te && op.fb ? at(O, op.te, "RBK") * 0.08 : 0);
        const blockNorm = block / (op.fb ? (op.te ? 1.0 : 0.92) : op.te ? 0.88 : 0.8);
        const runDef =
          avg(dp.dl.map((p) => (at(D, p, "BSH") + at(D, p, "STR")) / 2)) * 0.55 +
          avg(dp.lbs.map((p) => (at(D, p, "TAK") + at(D, p, "BSH")) / 2)) * 0.35 +
          at(D, dp.ss, "TAK") * 0.1 - (dp.lbs.length < 3 ? 2 : 0);
        const runner = at(O, rb, "SPD") * 0.25 + at(O, rb, "AGI") * 0.25 + at(O, rb, "BTK") * 0.3 + at(O, rb, "ACC") * 0.2;
        const mean = 4.4 + (blockNorm - runDef) * 0.09 + (runner - 82) * 0.07;
        yards = Math.round(normal(r, mean, 3.2));
        if (chance(r, 0.1)) yards -= randInt(r, 1, 4); // stuffed
        if (chance(r, clamp(0.03 + (runner - 82) * 0.002 + (blockNorm - runDef) * 0.0015, 0.005, 0.08))) yards += randInt(r, 10, 60);
        const rl = line(off, rb);
        add(rl, "rushAtt", 1);
        text = `${rb.name} runs for ${yards >= 0 ? yards : `a loss of ${-yards}`}${yards >= 0 ? ` yard${yards === 1 ? "" : "s"}` : ""}.`;
        tackler = pickTackler(yards > 8 ? [dp.fs, dp.ss, ...dp.cbs] : [...dp.dl, ...dp.lbs, dp.ss]);
        if (chance(r, clamp(0.011 - (at(O, rb, "CAR") - 80) * 0.0006, 0.002, 0.03))) {
          turnover = true;
          add(rl, "fumLost", 1);
          add(line(def, tackler), "ff", 1);
          text += ` FUMBLE! Recovered by ${abbr(def)}.`;
        }
      }

      // Cap gains at the goal line
      const scored = !turnover && yl + yards >= 100;
      if (scored) yards = 100 - yl;
      const safety = !turnover && yl + yards <= 0;

      if (ballCarrier && !turnover) {
        const bl = line(off, ballCarrier);
        if (isPass && ballCarrier !== op.qb) {
          add(bl, "recYds", yards);
          add(line(off, op.qb), "passYds", yards);
          teamStats[off].passYds += yards;
        } else if (!isPass) {
          add(bl, "rushYds", yards);
          teamStats[off].rushYds += yards;
        }
      }
      if (tackler && !scored && !safety) add(line(def, tackler), "tkl", 1);
      teamStats[off].yards += turnover ? 0 : yards;
      gained += turnover ? 0 : yards;

      // Injuries on contact
      if (ballCarrier) maybeInjure(off, ballCarrier, 1.3);
      if (tackler) maybeInjure(def, tackler, 0.8);
      if (chance(r, 0.3)) maybeInjure(off, op.ol[Math.floor(r() * 5)], 0.6);

      tire(O, offOn);
      tire(D, defOn);

      // Clock
      const secs = clockStops ? randInt(r, 5, 8) : urgent ? randInt(r, 12, 22) : randInt(r, 26, 42);
      runClock(secs, off);

      if (turnover) {
        teamStats[off].turnovers++;
        log({ ...pre, text, kind: "turnover" });
        finish(isPass && text.includes("INTERCEPTED") ? "Interception" : "Fumble");
        const newYl = clamp(100 - (yl + yards), 1, 99);
        return { next: def, yl: newYl };
      }

      if (scored) {
        if (ballCarrier) {
          const bl = line(off, ballCarrier);
          if (isPass && ballCarrier !== op.qb) {
            add(bl, "recTd", 1);
            add(line(off, op.qb), "passTd", 1);
          } else add(bl, "rushTd", 1);
        }
        log({ ...pre, text: text + " TOUCHDOWN!", kind: "score" });
        addScore(off, 6);
        extraPoint(off);
        finish("Touchdown");
        if (overtime) gameOver = true;
        return { next: off, yl: null };
      }
      if (safety) {
        log({ ...pre, text: text + " SAFETY!", kind: "score" });
        addScore(def, 2);
        finish("Safety");
        return { next: off, yl: null }; // offense free-kicks
      }

      log({ ...pre, text, kind: "play" });

      yl += yards;
      toGo -= yards;
      if (toGo <= 0) {
        down = 1;
        toGo = Math.min(10, 100 - yl);
        teamStats[off].firstDowns++;
      } else {
        down++;
        if (down > 4) {
          log({ offense: off, text: `Turnover on downs.`, kind: "turnover" });
          finish("Downs");
          return { next: def, yl: clamp(100 - yl, 1, 99) };
        }
      }
    }
  };

  // ---- game loop --------------------------------------------------------------
  const openingReceiver: Side = chance(r, 0.5) ? "home" : "away";
  log({ offense: openingReceiver, text: `${abbr(openingReceiver)} will receive the opening kickoff.`, kind: "info" });
  let kicking: Side = other(openingReceiver);
  let possession: { side: Side; yl: number } | null = null;
  let halfKickDone = false;
  let otStarted = false;

  let guard = 0;
  while (!gameOver && guard++ < 400) {
    if (q === 3 && !halfKickDone) {
      halfKickDone = true;
      kicking = openingReceiver;
      possession = null;
    }
    if (overtime && !otStarted) {
      otStarted = true;
      kicking = chance(r, 0.5) ? "home" : "away";
      possession = null;
    }
    if (!possession) {
      const yl = kickoff(kicking);
      if (yl < 0) {
        // kick return TD: the scoring team kicks next
        kicking = other(kicking);
        continue;
      }
      possession = { side: other(kicking), yl };
    }
    const res = drive(possession.side, possession.yl);
    if (gameOver) break;
    if (res.yl === null) {
      // Scoring play or period end -> kickoff by the team that just had the ball (score) or new half handled above
      kicking = res.next;
      possession = null;
      if (overtime && score.home !== score.away) {
        gameOver = true;
        break;
      }
    } else {
      possession = { side: res.next, yl: res.yl };
    }
  }

  // Playoff games cannot end tied: settle with a final kick-off duel (very rare).
  if (!allowTie && score.home === score.away) {
    const s: Side = chance(r, 0.5) ? "home" : "away";
    addScore(s, 3);
    log({ offense: s, text: `${abbr(s)} wins it with a field goal in extended overtime.`, kind: "score" });
  }
  log({ offense: "home", text: `Final: ${abbr("away")} ${score.away}, ${abbr("home")} ${score.home}.`, kind: "info" });

  return {
    home: { name: homeSheet.name, abbr: homeSheet.abbr, color: homeSheet.color, score: score.home, quarters: quarters.home },
    away: { name: awaySheet.name, abbr: awaySheet.abbr, color: awaySheet.color, score: score.away, quarters: quarters.away },
    overtime,
    plays,
    drives,
    players,
    injuries: injuries.filter((i) => i.weeks > 0),
    teamStats,
  };
}

function pickNote(r: Rng, weeks: number) {
  if (weeks === 0) return "minor knock";
  const notes = weeks >= 18 ? ["torn ACL", "broken leg", "torn Achilles"] : weeks >= 4 ? ["high ankle sprain", "broken hand", "MCL sprain", "hamstring strain"] : ["ankle sprain", "concussion", "shoulder sprain", "hamstring tightness", "knee bruise"];
  return notes[Math.floor(r() * notes.length)];
}

/** Quick score-only sim for CPU-vs-CPU games elsewhere in the league. */
export function quickSim(a: { overall: number; offense: number; defense: number }, b: { overall: number; offense: number; defense: number }, r: Rng, allowTie = true) {
  const pts = (off: number, def: number) => Math.max(0, Math.round(normal(r, 22 + (off - def) * 0.9, 9.5)));
  let sa = pts(a.offense, b.defense) + 1; // slight home edge for "a"
  let sb = pts(b.offense, a.defense);
  if (sa === sb && (!allowTie || r() < 0.85)) {
    if (r() < 0.5 + (a.overall - b.overall) * 0.02) sa += 3;
    else sb += 3;
  }
  return { a: sa, b: sb };
}
