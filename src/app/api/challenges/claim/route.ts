import { CHALLENGE_BY_ID, periodKey } from "@/lib/game/challenges";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";

export const POST = withUser(async (user, req) => {
  const { challengeId } = await body<{ challengeId: string }>(req);
  const c = CHALLENGE_BY_ID[challengeId];
  if (!c) throw bad("Unknown challenge");
  const coins = await db.$transaction(async (tx) => {
    const res = await tx.challengeProgress.updateMany({
      where: { userId: user.id, challengeId: c.id, periodKey: periodKey(c.period), claimed: false, progress: { gte: c.target } },
      data: { claimed: true },
    });
    if (res.count === 0) throw bad("Not complete yet (or already claimed)");
    return changeCoins(tx, user.id, c.reward, `Challenge: ${c.title}`);
  });
  return json({ coins });
});
