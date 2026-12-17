import { getCard } from "@/lib/game/catalog";
import { QUICK_SELL_RATE } from "@/lib/game/config";
import { recordCollection, recordEvents } from "@/lib/server/challenges";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { dropFromLineup } from "@/lib/server/team";

export const POST = withUser(async (user, req) => {
  const { ids } = await body<{ ids: string[] }>(req);
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) throw bad("Choose cards to sell");
  const coins = await db.$transaction(async (tx) => {
    const owned = await tx.ownedCard.findMany({ where: { userId: user.id, id: { in: ids } } });
    if (owned.length !== new Set(ids).size) throw bad("Some of those cards are not yours");
    const total = owned.reduce((s, o) => s + Math.floor(getCard(o.cardId).value * QUICK_SELL_RATE), 0);
    // The delete count guards against the same cards being sold twice by concurrent requests.
    const del = await tx.ownedCard.deleteMany({ where: { userId: user.id, id: { in: ids } } });
    if (del.count !== owned.length) throw bad("Those cards were already sold");
    await dropFromLineup(tx, user, ids);
    const bal = await changeCoins(tx, user.id, total, `Sold ${owned.length} card${owned.length > 1 ? "s" : ""}`);
    await recordEvents(tx, user.id, { card_sold: owned.length });
    await recordCollection(tx, user.id);
    return bal;
  });
  return json({ coins });
});
