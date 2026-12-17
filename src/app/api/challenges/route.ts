import { CHALLENGES, periodKey } from "@/lib/game/challenges";
import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async (user) => {
  const rows = await db.challengeProgress.findMany({ where: { userId: user.id } });
  const map = new Map(rows.map((r) => [`${r.challengeId}|${r.periodKey}`, r]));
  return json({
    challenges: CHALLENGES.map((c) => {
      const row = map.get(`${c.id}|${periodKey(c.period)}`);
      return { ...c, progress: row?.progress ?? 0, claimed: row?.claimed ?? false };
    }),
  });
});
