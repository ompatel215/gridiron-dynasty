import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";
import { ownedView, parseLineup } from "@/lib/server/team";

export const GET = withUser(async (user) => {
  const owned = await db.ownedCard.findMany({ where: { userId: user.id }, orderBy: { acquiredAt: "desc" } });
  const lineup = parseLineup(user);
  const inLineup = new Set(Object.values(lineup));
  return json({ cards: owned.map((o) => ({ ...ownedView(o), inLineup: inLineup.has(o.id) })) });
});
