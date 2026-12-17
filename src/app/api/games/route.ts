import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async (user) => {
  const games = await db.game.findMany({
    where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20,
    select: { id: true, kind: true, week: true, opponent: true, home: true, userScore: true, oppScore: true, result: true, reward: true, createdAt: true },
  });
  return json({ games });
});
