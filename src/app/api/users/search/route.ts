import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async (user, req: Request) => {
  const q = ((req as NextRequest).nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  if (q.length < 2) return json({ users: [] });
  const users = await db.user.findMany({
    where: { username: { startsWith: q }, onboarded: true, NOT: { id: user.id } },
    select: { username: true, teamName: true }, take: 10,
  });
  return json({ users });
});
