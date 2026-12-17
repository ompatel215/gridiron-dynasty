import type { NextRequest } from "next/server";
import { CARDS } from "@/lib/game/catalog";
import { BUY_RATE } from "@/lib/game/config";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async (_user, req: Request) => {
  const sp = (req as NextRequest).nextUrl.searchParams;
  const q = (sp.get("q") ?? "").toLowerCase();
  const pos = sp.get("pos");
  const tier = sp.get("tier");
  const team = sp.get("team");
  const program = sp.get("program");
  const sort = sp.get("sort") ?? "ovr";
  const maxPrice = Number(sp.get("maxPrice") ?? 0);
  const page = Math.max(0, Number(sp.get("page") ?? 0));
  let list = CARDS.filter(
    (c) =>
      (!q || c.name.toLowerCase().includes(q)) &&
      (!pos || c.pos === pos) &&
      (!tier || c.tier === tier) &&
      (!team || c.franchiseId === team) &&
      (!program || c.program === program) &&
      (!maxPrice || c.value * BUY_RATE <= maxPrice),
  );
  list = [...list].sort((a, b) => (sort === "price" ? b.value - a.value : sort === "priceAsc" ? a.value - b.value : b.ovr - a.ovr || b.value - a.value));
  const PAGE = 48;
  return json({
    total: list.length,
    page,
    pages: Math.ceil(list.length / PAGE),
    cards: list.slice(page * PAGE, page * PAGE + PAGE).map((c) => ({ card: c, price: Math.ceil(c.value * BUY_RATE) })),
  });
});
