import type { Season, User } from "@prisma/client";
import { DIFFICULTIES, SEASON_REWARDS, type Difficulty } from "../game/config";
import { FRANCHISES, FRANCHISE_BY_ID } from "../game/franchises";
import { mulberry32, randomSeed } from "../game/rng";
import {
  REGULAR_WEEKS, ROUND_LABEL, buildSchedule, nextPlayoffGames, playoffSeeds, standings, sortTeams,
  type SeasonGame, type SeasonState,
} from "../game/season/league";
import { quickSim, simulateGame, type GameResult, type PlayerLine, type Side } from "../game/sim/engine";
import { cpuTeamSheet } from "../game/teams";
import { recordEvents, type EventCounts } from "./challenges";
import { changeCoins } from "./coins";
import { db, type Tx } from "./db";
import { bad } from "./http";
import { loadUserSheet } from "./team";

export function parseState(s: Season): SeasonState {
  return JSON.parse(s.state) as SeasonState;
}

export async function activeSeason(userId: string) {
  return db.season.findFirst({ where: { userId, status: "active" }, orderBy: { createdAt: "desc" } });
}

export async function startSeason(user: User, difficulty: Difficulty) {
  if (!DIFFICULTIES[difficulty]) throw bad("Unknown difficulty");
  if (!user.franchiseId) throw bad("Pick a home franchise first");
  if (await activeSeason(user.id)) throw bad("You already have a season in progress");
  const number = (await db.season.count({ where: { userId: user.id } })) + 1;
  const offset = DIFFICULTIES[difficulty].cpuOffset;
  const ratings: SeasonState["ratings"] = {};
  for (const f of FRANCHISES) ratings[f.id] = cpuTeamSheet(f.id, offset).ratings;
  const state: SeasonState = {
    userFranchise: user.franchiseId,
    ratings,
    games: buildSchedule(number, randomSeed()),
    earned: 0,
  };
  return db.season.create({
    data: { userId: user.id, number, difficulty, state: JSON.stringify(state) },
  });
}

export interface PlayedSummary {
  gameId: string;
  label: string;
  opponent: string;
  userScore: number;
  oppScore: number;
  result: "W" | "L" | "T";
  reward: number;
}

/** Advance one week (mode "week") or all the way to the end of the season (mode "season"). */
export async function advanceSeason(user: User, mode: "week" | "season") {
  const played: PlayedSummary[] = [];
  const messages: string[] = [];
  for (let guard = 0; guard < 30; guard++) {
    const done = await db.$transaction(async (tx) => {
      const season = await tx.season.findFirst({ where: { userId: user.id, status: "active" }, orderBy: { createdAt: "desc" } });
      if (!season) throw bad("No active season");
      const freshUser = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
      const res = await advanceOneWeek(tx, freshUser, season);
      played.push(...res.played);
      messages.push(...res.messages);
      return res.finished;
    }, { timeout: 30000 });
    if (done || mode === "week") break;
  }
  return { played, messages };
}

async function advanceOneWeek(tx: Tx, user: User, season: Season) {
  // Claim this week first: a concurrent request for the same week finds nothing to update and stops.
  const claim = await tx.season.updateMany({
    where: { id: season.id, week: season.week, phase: season.phase, status: "active" },
    data: { state: season.state },
  });
  if (claim.count === 0) throw bad("This week is already being played");
  const state = parseState(season);
  const diff = DIFFICULTIES[season.difficulty as Difficulty];
  const offset = diff.cpuOffset;
  const mult = diff.rewardMult;
  const me = state.userFranchise;
  const played: PlayedSummary[] = [];
  const messages: string[] = [];
  const events: EventCounts = {};
  const bump = (k: keyof EventCounts, v: number) => (events[k] = (events[k] ?? 0) + v);
  const rng = mulberry32(randomSeed());
  let finished = false;

  const playUserGame = async (g: SeasonGame, playoff: boolean) => {
    const { sheet } = await loadUserSheet(tx, user);
    const userHome = g.home === me;
    const opp = userHome ? g.away : g.home;
    const cpu = cpuTeamSheet(opp, offset);
    const result = simulateGame(userHome ? sheet : cpu, userHome ? cpu : sheet, { allowTie: !playoff, injuries: true });
    const us: Side = userHome ? "home" : "away";
    const them: Side = userHome ? "away" : "home";
    const userScore = result[us].score;
    const oppScore = result[them].score;
    const outcome = userScore > oppScore ? "W" : userScore < oppScore ? "L" : "T";
    g.homeScore = result.home.score;
    g.awayScore = result.away.score;
    g.played = true;

    let reward = Math.round(SEASON_REWARDS.gamePlayed * mult);
    if (outcome === "W") reward += Math.round((playoff ? SEASON_REWARDS.playoffWin : SEASON_REWARDS.win) * mult);
    if (outcome === "T") reward += Math.round(SEASON_REWARDS.tie * mult);
    if (playoff && g.round === "final" && outcome === "W") reward += Math.round(SEASON_REWARDS.championship * mult);

    const label = g.round ? ROUND_LABEL[g.round] : `Week ${g.week}`;
    const game = await tx.game.create({
      data: {
        userId: user.id, kind: playoff ? "playoff" : "season", seasonId: season.id, week: g.week,
        opponent: FRANCHISE_BY_ID[opp] ? `${FRANCHISE_BY_ID[opp].city} ${FRANCHISE_BY_ID[opp].name}` : opp,
        opponentId: opp, home: userHome, userScore, oppScore, result: outcome, reward,
        log: JSON.stringify({ label, userSide: us, ...result }),
      },
    });
    g.gameId = game.id;
    await changeCoins(tx, user.id, reward, `${label}: ${outcome} ${userScore}-${oppScore}`);
    state.earned += reward;
    await applyCardStats(tx, result, us);
    await applyInjuries(tx, user.id, result, us);
    tallyEvents(result, us, outcome, bump);
    played.push({ gameId: game.id, label, opponent: game.opponent, userScore, oppScore, result: outcome, reward });
    return outcome;
  };

  const quick = (g: SeasonGame, playoff: boolean) => {
    const s = quickSim(state.ratings[g.home], state.ratings[g.away], rng, !playoff);
    g.homeScore = s.a;
    g.awayScore = s.b;
    g.played = true;
  };

  if (season.phase === "regular") {
    const week = season.week;
    // Injuries heal by a week before this week's game.
    await tx.ownedCard.updateMany({ where: { userId: user.id, injuryWeeks: { gt: 0 } }, data: { injuryWeeks: { decrement: 1 } } });
    for (const g of state.games.filter((x) => x.week === week && !x.played)) {
      if (g.home === me || g.away === me) await playUserGame(g, false);
      else quick(g, false);
    }
    if (!state.games.some((x) => x.week === week && (x.home === me || x.away === me))) messages.push(`Week ${week}: bye week.`);

    if (week >= REGULAR_WEEKS) {
      const rows = standings(state.games);
      state.seeds = playoffSeeds(rows);
      const conf = FRANCHISE_BY_ID[me].conference;
      const seed = state.seeds[conf].indexOf(me);
      const divIds = FRANCHISES.filter((f) => f.conference === conf && f.division === FRANCHISE_BY_ID[me].division).map((f) => f.id);
      if (sortTeams(divIds, rows)[0] === me) {
        const r = Math.round(SEASON_REWARDS.divisionTitle * mult);
        await changeCoins(tx, user.id, r, "Division title");
        state.earned += r;
        messages.push(`Division champions! +${r} coins.`);
      }
      if (seed >= 0) {
        const r = Math.round(SEASON_REWARDS.makePlayoffs * mult);
        await changeCoins(tx, user.id, r, "Made the playoffs");
        state.earned += r;
        bump("playoffs_made", 1);
        messages.push(`You made the playoffs as the #${seed + 1} seed! +${r} coins.`);
      } else {
        state.userEliminated = true;
        messages.push("Missed the playoffs this year.");
      }
      state.games.push(...nextPlayoffGames(state));
      await tx.season.update({ where: { id: season.id }, data: { week: week + 1, phase: "playoffs", state: JSON.stringify(state) } });
    } else {
      await tx.season.update({ where: { id: season.id }, data: { week: week + 1, state: JSON.stringify(state) } });
    }
  } else if (season.phase === "playoffs") {
    // Once the user is out, finish the bracket in one go.
    for (let round = 0; round < 4; round++) {
      await tx.ownedCard.updateMany({ where: { userId: user.id, injuryWeeks: { gt: 0 } }, data: { injuryWeeks: { decrement: 1 } } });
      const pending = state.games.filter((g) => g.round && !g.played);
      for (const g of pending) {
        if (g.home === me || g.away === me) {
          const outcome = await playUserGame(g, true);
          if (outcome === "L") {
            state.userEliminated = true;
            messages.push(`Eliminated in the ${ROUND_LABEL[g.round!]}.`);
          } else if (g.round === "final") {
            bump("championship", 1);
            messages.push("CHAMPIONS! You won the Championship Bowl!");
          }
        } else quick(g, true);
      }
      const next = nextPlayoffGames(state);
      if (!next.length) {
        const fin = state.games.find((g) => g.round === "final")!;
        state.champion = fin.homeScore! > fin.awayScore! ? fin.home : fin.away;
        finished = true;
        break;
      }
      state.games.push(...next);
      if (!state.userEliminated) break;
    }
    if (finished) {
      bump("season_completed", 1);
      await tx.ownedCard.updateMany({ where: { userId: user.id }, data: { injuryWeeks: 0, injuryNote: null } });
      await tx.season.update({ where: { id: season.id }, data: { status: "complete", phase: "done", state: JSON.stringify(state) } });
    } else {
      await tx.season.update({ where: { id: season.id }, data: { week: season.week + 1, state: JSON.stringify(state) } });
    }
  } else {
    finished = true;
  }

  await recordEvents(tx, user.id, events);
  return { played, messages, finished };
}

export function tallyEvents(result: GameResult, us: Side, outcome: string, bump: (k: keyof EventCounts, v: number) => void) {
  bump("game_played", 1);
  if (outcome === "W") bump("game_won", 1);
  for (const p of Object.values(result.players)) {
    if (p.team !== us) continue;
    bump("td", (p.rushTd ?? 0) + (p.recTd ?? 0));
    bump("pass_td", p.passTd ?? 0);
    bump("rush_yds", Math.max(0, p.rushYds ?? 0));
    bump("sack", p.sck ?? 0);
  }
}

const SUM_KEYS: (keyof PlayerLine)[] = [
  "passAtt", "passCmp", "passYds", "passTd", "passInt", "sacked", "rushAtt", "rushYds", "rushTd", "fumLost",
  "tgt", "rec", "recYds", "recTd", "tkl", "sck", "defInt", "pd", "ff", "fgm", "fga", "xpm", "xpa", "punts", "puntYds",
];

/** Add this game's box score to each owned card's career line. */
export async function applyCardStats(tx: Tx, result: GameResult, us: Side) {
  for (const [key, line] of Object.entries(result.players)) {
    if (line.team !== us || key.startsWith("repl-")) continue;
    const card = await tx.ownedCard.findUnique({ where: { id: key }, select: { stats: true } });
    if (!card) continue;
    const s = JSON.parse(card.stats || "{}") as Record<string, number>;
    s.games = (s.games ?? 0) + 1;
    for (const k of SUM_KEYS) {
      const v = line[k] as number | undefined;
      if (v) s[k] = (s[k] ?? 0) + v;
    }
    if (line.fgLong) s.fgLong = Math.max(s.fgLong ?? 0, line.fgLong);
    await tx.ownedCard.update({ where: { id: key }, data: { stats: JSON.stringify(s) } });
  }
}

async function applyInjuries(tx: Tx, userId: string, result: GameResult, us: Side) {
  for (const inj of result.injuries) {
    if (inj.team !== us || inj.key.startsWith("repl-")) continue;
    await tx.ownedCard.updateMany({ where: { id: inj.key, userId }, data: { injuryWeeks: inj.weeks, injuryNote: inj.note } });
  }
}
