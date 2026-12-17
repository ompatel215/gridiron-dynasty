import { db } from "@/lib/server/db";
import { HttpError, json, withUser } from "@/lib/server/http";

export const GET = withUser(async (user, _req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const g = await db.game.findFirst({ where: { id, userId: user.id } });
  if (!g) throw new HttpError(404, "Game not found");
  return json({ game: { ...g, log: JSON.parse(g.log) } });
});
