import { H2H_REWARDS } from "@/lib/game/config";
import { simulateGame } from "@/lib/game/sim/engine";
import { recordEvents } from "@/lib/server/challenges";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { tallyEvents } from "@/lib/server/season";
import { loadUserSheet } from "@/lib/server/team";
import type { EventCounts } from "@/lib/server/challenges";

/** Head-to-head: your current team against a friend's current team. Friend's account is not affected. */
export const POST = withUser(async (user, req) => {
  const { username } = await body<{ username: string }>(req);
  const opp = await db.user.findFirst({ where: { username: (username ?? "").trim().toLowerCase(), onboarded: true } });
  if (!opp) throw bad("No player with that username");
  if (opp.id === user.id) throw bad("You can't play yourself");
  const res = await db.$transaction(async (tx) => {
    const mine = await loadUserSheet(tx, user);
    const theirs = await loadUserSheet(tx, opp);
    if (!mine.roster.length) throw bad("Build your team first");
    if (!theirs.roster.length) throw bad("Their team has no players yet");
    const result = simulateGame(mine.sheet, theirs.sheet, { injuries: false, allowTie: false });
    const us = result.home.score;
    const them = result.away.score;
    const outcome = us > them ? "W" : "L";
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const rewardedToday = await tx.game.count({ where: { userId: user.id, kind: "h2h", reward: { gt: 0 }, createdAt: { gte: startOfDay } } });
    const reward = rewardedToday < H2H_REWARDS.dailyRewardedGames ? (outcome === "W" ? H2H_REWARDS.win : H2H_REWARDS.loss) : 0;
    const game = await tx.game.create({
      data: {
        userId: user.id, kind: "h2h", opponent: `${opp.teamName} (@${opp.username})`, opponentId: opp.id, home: true,
        userScore: us, oppScore: them, result: outcome, reward,
        log: JSON.stringify({ label: "Head-to-Head", userSide: "home", ...result }),
      },
    });
    if (reward) await changeCoins(tx, user.id, reward, `Head-to-head vs @${opp.username}`);
    const events: EventCounts = { h2h_played: 1 };
    tallyEvents(result, "home", outcome, (k, v) => (events[k] = (events[k] ?? 0) + v));
    await recordEvents(tx, user.id, events);
    return { gameId: game.id, userScore: us, oppScore: them, result: outcome, reward };
  });
  return json(res);
});
