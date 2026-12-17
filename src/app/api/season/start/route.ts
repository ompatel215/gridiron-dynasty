import type { Difficulty } from "@/lib/game/config";
import { body, json, withUser } from "@/lib/server/http";
import { startSeason } from "@/lib/server/season";

export const POST = withUser(async (user, req) => {
  const { difficulty } = await body<{ difficulty: Difficulty }>(req);
  const s = await startSeason(user, difficulty);
  return json({ id: s.id });
});
