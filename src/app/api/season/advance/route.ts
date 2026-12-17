import { body, json, withUser } from "@/lib/server/http";
import { advanceSeason } from "@/lib/server/season";

export const POST = withUser(async (user, req) => {
  const { mode } = await body<{ mode: "week" | "season" }>(req);
  const res = await advanceSeason(user, mode === "season" ? "season" : "week");
  return json(res);
});
