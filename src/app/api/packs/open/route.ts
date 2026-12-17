import { mulberry32, randomSeed } from "@/lib/game/rng";
import { PACK_BY_ID, openPack } from "@/lib/game/packs";
import { recordCollection, recordEvents } from "@/lib/server/challenges";
import { changeCoins } from "@/lib/server/coins";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { addToRosterIfRoom, ownedView } from "@/lib/server/team";

export const POST = withUser(async (user, req) => {
  const { packId } = await body<{ packId: string }>(req);
  const def = PACK_BY_ID[packId];
  if (!def) throw bad("Unknown pack");
  const cards = openPack(def, mulberry32(randomSeed()));
  const result = await db.$transaction(async (tx) => {
    const coins = await changeCoins(tx, user.id, -def.price, `Opened ${def.name}`);
    const created = [];
    for (const c of cards) created.push(await tx.ownedCard.create({ data: { userId: user.id, cardId: c.id, source: def.id } }));
    await addToRosterIfRoom(tx, user.id, created.map((c) => c.id));
    await tx.packOpening.create({ data: { userId: user.id, packId: def.id, price: def.price, cards: JSON.stringify(cards.map((c) => c.id)) } });
    await recordEvents(tx, user.id, { pack_opened: 1 });
    await recordCollection(tx, user.id);
    return { coins, created };
  });
  return json({ coins: result.coins, cards: result.created.map(ownedView) });
});
