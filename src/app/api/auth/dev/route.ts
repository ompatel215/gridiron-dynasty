import { createSession, devLoginEnabled } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { body, json } from "@/lib/server/http";

/** Local-development login so the game can be tried without Google credentials. Disabled in production. */
export async function POST(req: Request) {
  if (!devLoginEnabled()) return json({ error: "Not available" }, 404);
  const { name } = await body<{ name?: string }>(req);
  const handle = (name || "tester").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "tester";
  const email = `${handle}@dev.local`;
  const user = (await db.user.findUnique({ where: { email } })) ?? (await db.user.create({ data: { email, displayName: handle } }));
  await createSession(user.id);
  return json({ ok: true, onboarded: user.onboarded });
}
