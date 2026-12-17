// Season structure: NFL-style 17-game schedule over 18 weeks, standings, and a 7-team-per-conference playoff.
import { FRANCHISES, FRANCHISE_BY_ID, type Conference, type Division } from "../franchises";
import { mulberry32, shuffle, type Rng } from "../rng";

export interface SeasonGame {
  id: string;
  week: number;
  home: string; // franchise id (the user's team occupies its franchise's slot)
  away: string;
  homeScore?: number;
  awayScore?: number;
  played: boolean;
  gameId?: string; // full play-by-play record when the user's team played
  round?: PlayoffRound;
}

export type PlayoffRound = "wildcard" | "divisional" | "conference" | "final";
export const ROUND_LABEL: Record<PlayoffRound, string> = {
  wildcard: "Wild Card", divisional: "Divisional Round", conference: "Conference Championship", final: "Championship Bowl",
};
export const ROUND_WEEK: Record<PlayoffRound, number> = { wildcard: 19, divisional: 20, conference: 21, final: 22 };
export const REGULAR_WEEKS = 18;

export interface TeamRating {
  overall: number;
  offense: number;
  defense: number;
}

export interface SeasonState {
  userFranchise: string;
  ratings: Record<string, TeamRating>; // CPU teams (difficulty applied)
  games: SeasonGame[];
  seeds?: Record<Conference, string[]>;
  champion?: string;
  userEliminated?: boolean;
  earned: number;
}

const DIVS: Division[] = ["East", "North", "South", "West"];

function divTeams(conf: Conference, div: Division) {
  return FRANCHISES.filter((f) => f.conference === conf && f.division === div);
}

/** Matchups for a season, following the NFL rotation formula. */
function matchups(seasonNumber: number, r: Rng): [string, string][] {
  const y = seasonNumber;
  const games: [string, string][] = [];
  const pushPair = (a: string, b: string, aHome: boolean) => games.push(aHome ? [a, b] : [b, a]);

  for (const conf of ["AC", "NC"] as Conference[]) {
    // Division: home and away
    for (const div of DIVS) {
      const t = divTeams(conf, div);
      for (let i = 0; i < t.length; i++)
        for (let j = i + 1; j < t.length; j++) {
          pushPair(t[i].id, t[j].id, true);
          pushPair(t[i].id, t[j].id, false);
        }
    }
    // Intra-conference division rotation (3-year cycle)
    const rot = [
      [[0, 1], [2, 3]],
      [[0, 2], [1, 3]],
      [[0, 3], [1, 2]],
    ][y % 3];
    for (const [d1, d2] of rot) {
      const A = divTeams(conf, DIVS[d1]);
      const B = divTeams(conf, DIVS[d2]);
      A.forEach((a, i) => B.forEach((b, j) => pushPair(a.id, b.id, (i + j + y) % 2 === 0)));
    }
    // Same-place games vs the two divisions that are not this year's rotation partner
    const isRot = (x: number, y: number) => rot.some((p) => p.includes(x) && p.includes(y));
    for (let x = 0; x < 4; x++)
      for (let z = x + 1; z < 4; z++) {
        if (isRot(x, z)) continue;
        const A = divTeams(conf, DIVS[x]);
        const B = divTeams(conf, DIVS[z]);
        A.forEach((a, i) => pushPair(a.id, B[i].id, (i + y + x) % 2 === 0));
      }
  }
  // Inter-conference (4-year cycle) and the 17th game
  for (let d = 0; d < 4; d++) {
    const A = divTeams("AC", DIVS[d]);
    const B = divTeams("NC", DIVS[(d + y) % 4]);
    A.forEach((a, i) => B.forEach((b, j) => pushPair(a.id, b.id, (i + j + d) % 2 === 0)));
    const C = divTeams("NC", DIVS[(d + y + 2) % 4]);
    A.forEach((a, i) => pushPair(a.id, C[i].id, (y + d) % 2 === 0));
  }
  void r;
  return games;
}

/**
 * Spread matchups over 18 weeks so no team plays twice in a week and each team
 * gets exactly one bye (weeks 5-12). Each week is a perfect matching of the
 * teams not on bye, found by backtracking; the whole thing restarts on a dead end.
 */
function assignWeeks(pairs: [string, string][], r: Rng): SeasonGame[] {
  const ids = FRANCHISES.map((f) => f.id);
  for (let attempt = 0; attempt < 200; attempt++) {
    const remaining = pairs.map((p, i) => ({ i, home: p[0], away: p[1] }));
    const byeWeek = new Map<string, number>();
    shuffle(r, ids).forEach((id, i) => byeWeek.set(id, 5 + Math.floor(i / 4)));
    const out: SeasonGame[] = [];
    let ok = true;
    for (let w = 1; w <= REGULAR_WEEKS && ok; w++) {
      const active = ids.filter((id) => byeWeek.get(id) !== w);
      const chosen = matchWeek(active, remaining, r);
      if (!chosen) {
        ok = false;
        break;
      }
      for (const g of chosen) {
        out.push({ id: "", week: w, home: g.home, away: g.away, played: false });
        remaining.splice(remaining.indexOf(g), 1);
      }
    }
    if (ok && remaining.length === 0) {
      out.sort((a, b) => a.week - b.week || a.home.localeCompare(b.home));
      out.forEach((g, i) => (g.id = `g${i}`));
      return out;
    }
  }
  throw new Error("Could not build schedule");
}

type Edge = { i: number; home: string; away: string };

function matchWeek(active: string[], edges: Edge[], r: Rng): Edge[] | null {
  const byTeam = new Map<string, Edge[]>();
  for (const id of active) byTeam.set(id, []);
  for (const e of edges) {
    if (byTeam.has(e.home) && byTeam.has(e.away)) {
      byTeam.get(e.home)!.push(e);
      byTeam.get(e.away)!.push(e);
    }
  }
  // Remaining-games count: prioritise teams with the most games left so nobody is stranded.
  const left = new Map<string, number>();
  for (const e of edges) {
    left.set(e.home, (left.get(e.home) ?? 0) + 1);
    left.set(e.away, (left.get(e.away) ?? 0) + 1);
  }
  const used = new Set<string>();
  const chosen: Edge[] = [];
  let steps = 0;
  const solve = (): boolean => {
    if (++steps > 5000) return false;
    let best: string | null = null;
    let bestOpts: Edge[] = [];
    for (const id of active) {
      if (used.has(id)) continue;
      const opts = byTeam.get(id)!.filter((e) => !used.has(e.home) && !used.has(e.away));
      if (!opts.length) return false;
      if (best === null || opts.length < bestOpts.length) {
        best = id;
        bestOpts = opts;
      }
    }
    if (best === null) return true;
    const sorted = shuffle(r, bestOpts).sort((a, b) => {
      const oa = a.home === best ? a.away : a.home;
      const ob = b.home === best ? b.away : b.home;
      return (left.get(ob) ?? 0) - (left.get(oa) ?? 0);
    });
    for (const e of sorted) {
      used.add(e.home);
      used.add(e.away);
      chosen.push(e);
      if (solve()) return true;
      chosen.pop();
      used.delete(e.home);
      used.delete(e.away);
    }
    return false;
  };
  return solve() ? chosen : null;
}

export function buildSchedule(seasonNumber: number, seed: number): SeasonGame[] {
  const r = mulberry32(seed);
  const pairs = matchups(seasonNumber, r);
  return assignWeeks(pairs, r);
}

// ---------------------------------------------------------------------------
// Standings

export interface StandingRow {
  id: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  divW: number;
  divL: number;
  confW: number;
  confL: number;
  streak: string;
}

export function standings(games: SeasonGame[]): Record<string, StandingRow> {
  const rows: Record<string, StandingRow> = {};
  for (const f of FRANCHISES) rows[f.id] = { id: f.id, w: 0, l: 0, t: 0, pf: 0, pa: 0, divW: 0, divL: 0, confW: 0, confL: 0, streak: "" };
  for (const g of games) {
    if (!g.played || g.round) continue;
    const h = rows[g.home];
    const a = rows[g.away];
    const hs = g.homeScore!;
    const as = g.awayScore!;
    h.pf += hs; h.pa += as; a.pf += as; a.pa += hs;
    const fh = FRANCHISE_BY_ID[g.home];
    const fa = FRANCHISE_BY_ID[g.away];
    const sameDiv = fh.conference === fa.conference && fh.division === fa.division;
    const sameConf = fh.conference === fa.conference;
    const res = (row: StandingRow, won: boolean, tie: boolean) => {
      if (tie) row.t++;
      else if (won) row.w++;
      else row.l++;
      if (!tie && sameDiv) {
        if (won) row.divW++;
        else row.divL++;
      }
      if (!tie && sameConf) {
        if (won) row.confW++;
        else row.confL++;
      }
      const ch = tie ? "T" : won ? "W" : "L";
      row.streak = row.streak.startsWith(ch) ? `${ch}${Number(row.streak.slice(1)) + 1}` : `${ch}1`;
    };
    res(h, hs > as, hs === as);
    res(a, as > hs, hs === as);
  }
  return rows;
}

const pct = (w: number, l: number, t = 0) => (w + l + t === 0 ? 0 : (w + t / 2) / (w + l + t));

export function sortTeams(ids: string[], rows: Record<string, StandingRow>): string[] {
  return [...ids].sort((x, y) => {
    const a = rows[x];
    const b = rows[y];
    return (
      pct(b.w, b.l, b.t) - pct(a.w, a.l, a.t) ||
      pct(b.divW, b.divL) - pct(a.divW, a.divL) ||
      pct(b.confW, b.confL) - pct(a.confW, a.confL) ||
      b.pf - b.pa - (a.pf - a.pa) ||
      x.localeCompare(y)
    );
  });
}

export function divisionStandings(rows: Record<string, StandingRow>) {
  const out: { conf: Conference; div: Division; teams: StandingRow[] }[] = [];
  for (const conf of ["AC", "NC"] as Conference[])
    for (const div of DIVS) {
      const ids = divTeams(conf, div).map((f) => f.id);
      out.push({ conf, div, teams: sortTeams(ids, rows).map((id) => rows[id]) });
    }
  return out;
}

export function playoffSeeds(rows: Record<string, StandingRow>): Record<Conference, string[]> {
  const seeds = {} as Record<Conference, string[]>;
  for (const conf of ["AC", "NC"] as Conference[]) {
    const winners = DIVS.map((d) => sortTeams(divTeams(conf, d).map((f) => f.id), rows)[0]);
    const sortedWinners = sortTeams(winners, rows);
    const rest = sortTeams(
      FRANCHISES.filter((f) => f.conference === conf && !winners.includes(f.id)).map((f) => f.id),
      rows,
    );
    seeds[conf] = [...sortedWinners, ...rest.slice(0, 3)];
  }
  return seeds;
}

/** Games for the next playoff round, given results so far. */
export function nextPlayoffGames(state: SeasonState): SeasonGame[] {
  const seeds = state.seeds!;
  const played = state.games.filter((g) => g.round);
  const winner = (g: SeasonGame) => (g.homeScore! > g.awayScore! ? g.home : g.away);
  const roundGames = (round: PlayoffRound) => played.filter((g) => g.round === round);
  const mk = (round: PlayoffRound, home: string, away: string, i: number): SeasonGame => ({
    id: `${round}${i}`, week: ROUND_WEEK[round], home, away, played: false, round,
  });

  if (!roundGames("wildcard").length) {
    const out: SeasonGame[] = [];
    for (const conf of ["AC", "NC"] as Conference[]) {
      const s = seeds[conf];
      out.push(mk("wildcard", s[1], s[6], out.length), mk("wildcard", s[2], s[5], out.length + 1), mk("wildcard", s[3], s[4], out.length + 2));
    }
    return out;
  }
  const seedOf = (id: string) => {
    for (const conf of ["AC", "NC"] as Conference[]) {
      const i = seeds[conf].indexOf(id);
      if (i >= 0) return i;
    }
    return 99;
  };
  if (!roundGames("divisional").length) {
    const out: SeasonGame[] = [];
    for (const conf of ["AC", "NC"] as Conference[]) {
      const alive = [seeds[conf][0], ...roundGames("wildcard").filter((g) => FRANCHISE_BY_ID[g.home].conference === conf).map(winner)]
        .sort((a, b) => seedOf(a) - seedOf(b));
      out.push(mk("divisional", alive[0], alive[3], out.length), mk("divisional", alive[1], alive[2], out.length + 1));
    }
    return out;
  }
  if (!roundGames("conference").length) {
    const out: SeasonGame[] = [];
    for (const conf of ["AC", "NC"] as Conference[]) {
      const alive = roundGames("divisional").filter((g) => FRANCHISE_BY_ID[g.home].conference === conf).map(winner).sort((a, b) => seedOf(a) - seedOf(b));
      out.push(mk("conference", alive[0], alive[1], out.length));
    }
    return out;
  }
  if (!roundGames("final").length) {
    const champs = roundGames("conference").map(winner);
    return [mk("final", champs[0], champs[1], 0)];
  }
  return [];
}

export function userTeamGames(state: SeasonState) {
  return state.games.filter((g) => g.home === state.userFranchise || g.away === state.userFranchise);
}
