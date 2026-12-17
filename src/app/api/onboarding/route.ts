import { STARTING_COINS } from "@/lib/game/config";
import { FRANCHISE_BY_ID } from "@/lib/game/franchises";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";

export const POST = withUser(async (user, req) => {
  if (user.onboarded) throw bad("Already set up");
  const { username, teamName, franchiseId } = await body<{ username: string; teamName: string; franchiseId: string }>(req);
  const u = (username ?? "").trim().toLowerCase();
  const t = (teamName ?? "").trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) throw bad("Username must be 3-20 letters, numbers or underscores");
  if (t.length < 3 || t.length > 30) throw bad("Team name must be 3-30 characters");
  if (!FRANCHISE_BY_ID[franchiseId]) throw bad("Pick a franchise slot");
  const taken = await db.user.findFirst({ where: { username: { equals: u } } });
  if (taken && taken.id !== user.id) throw bad("That username is taken");
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { username: u, teamName: t, franchiseId, onboarded: true } });
    await changeCoins(tx, user.id, STARTING_COINS, "Welcome bonus");
  });
  return json({ ok: true });
}, { requireOnboarded: false });
