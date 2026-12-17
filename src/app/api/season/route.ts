import { DIFFICULTIES } from "@/lib/game/config";
import { FRANCHISE_BY_ID } from "@/lib/game/franchises";
import { ROUND_LABEL, divisionStandings, standings, userTeamGames } from "@/lib/game/season/league";
import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";
import { parseState } from "@/lib/server/season";
import { loadUserSheet, userTeamMeta } from "@/lib/server/team";

export const GET = withUser(async (user) => {
  const season = await db.season.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const { sheet } = await loadUserSheet(db, user);
  const base = { difficulties: DIFFICULTIES, team: { ...userTeamMeta(user), ratings: sheet.ratings } };
  if (!season) return json({ ...base, season: null });
  const state = parseState(season);
  const me = state.userFranchise;
  const name = (id: string) => (id === me ? userTeamMeta(user).name : `${FRANCHISE_BY_ID[id].city} ${FRANCHISE_BY_ID[id].name}`);
  const rows = standings(state.games);
  return json({
    ...base,
    season: {
      id: season.id, number: season.number, difficulty: season.difficulty, status: season.status, phase: season.phase,
      week: season.week, earned: state.earned, champion: state.champion ? name(state.champion) : null,
      userEliminated: !!state.userEliminated, userFranchise: me,
      schedule: userTeamGames(state).map((g) => ({
        id: g.id, week: g.week, label: g.round ? ROUND_LABEL[g.round] : `Week ${g.week}`,
        home: g.home === me, opponent: name(g.home === me ? g.away : g.home), opponentId: g.home === me ? g.away : g.home,
        opponentRating: state.ratings[g.home === me ? g.away : g.home]?.overall,
        played: g.played, userScore: g.home === me ? g.homeScore : g.awayScore, oppScore: g.home === me ? g.awayScore : g.homeScore, gameId: g.gameId,
      })),
      divisions: divisionStandings(rows).map((d) => ({
        conf: d.conf, div: d.div,
        teams: d.teams.map((t) => ({ ...t, name: name(t.id), user: t.id === me, rating: t.id === me ? sheet.ratings.overall : state.ratings[t.id].overall })),
      })),
      seeds: state.seeds ? Object.fromEntries(Object.entries(state.seeds).map(([c, ids]) => [c, ids.map((id) => ({ id, name: name(id), user: id === me }))])) : null,
      playoffGames: state.games.filter((g) => g.round).map((g) => ({
        round: ROUND_LABEL[g.round!], home: name(g.home), away: name(g.away), homeScore: g.homeScore, awayScore: g.awayScore, played: g.played,
        user: g.home === me || g.away === me, gameId: g.gameId,
      })),
    },
  });
});
