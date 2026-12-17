import { mulberry32, randomSeed } from "@/lib/game/rng";
import { starterPack } from "@/lib/game/packs";
import { recordCollection } from "@/lib/server/challenges";
import { db } from "@/lib/server/db";
import { bad, json, withUser } from "@/lib/server/http";
import { autoBuild, ownedView } from "@/lib/server/team";

export const POST = withUser(async (user) => {
  const cards = starterPack(mulberry32(randomSeed()));
  const created = await db.$transaction(async (tx) => {
    const claim = await tx.user.updateMany({ where: { id: user.id, starterOpened: false }, data: { starterOpened: true } });
    if (claim.count === 0) throw bad("Starter pack already opened");
    const out = [];
    for (const c of cards) out.push(await tx.ownedCard.create({ data: { userId: user.id, cardId: c.id, source: "starter" } }));
    await autoBuild(tx, { ...user, starterOpened: true });
    await recordCollection(tx, user.id);
    return out;
  });
  return json({ cards: created.map(ownedView) });
});
