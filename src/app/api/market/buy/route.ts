import { CARD_BY_ID } from "@/lib/game/catalog";
import { BUY_RATE } from "@/lib/game/config";
import { recordCollection } from "@/lib/server/challenges";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { addToRosterIfRoom, ownedView } from "@/lib/server/team";

export const POST = withUser(async (user, req) => {
  const { cardId } = await body<{ cardId: string }>(req);
  const card = CARD_BY_ID[cardId];
  if (!card) throw bad("Unknown card");
  const price = Math.ceil(card.value * BUY_RATE);
  const res = await db.$transaction(async (tx) => {
    const coins = await changeCoins(tx, user.id, -price, `Bought ${card.name}`);
    const owned = await tx.ownedCard.create({ data: { userId: user.id, cardId, source: "market" } });
    await addToRosterIfRoom(tx, user.id, [owned.id]);
    await recordCollection(tx, user.id);
    return { coins, owned };
  });
  return json({ coins: res.coins, card: ownedView(res.owned) });
});
