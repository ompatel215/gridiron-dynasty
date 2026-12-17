import { SETS } from "@/lib/game/sets";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async () => json({ sets: SETS }));
