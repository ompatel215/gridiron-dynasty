import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";
import { autoBuild } from "@/lib/server/team";

export const POST = withUser(async (user) => {
  await db.$transaction((tx) => autoBuild(tx, user));
  return json({ ok: true });
});
