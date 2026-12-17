import { getCard } from "@/lib/game/catalog";
import { randomCard } from "@/lib/game/packs";
import { mulberry32, randomSeed } from "@/lib/game/rng";
import { SET_BY_ID } from "@/lib/game/sets";
import { recordCollection, recordEvents } from "@/lib/server/challenges";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { addToRosterIfRoom, dropFromLineup, ownedView } from "@/lib/server/team";

export const POST = withUser(async (user, req) => {
  const { setId, ids } = await body<{ setId: string; ids: string[] }>(req);
  const set = SET_BY_ID[setId];
  if (!set) throw bad("Unknown set");
  const unique = [...new Set(ids ?? [])];
  if (unique.length !== set.requires.count) throw bad(`Choose exactly ${set.requires.count} cards`);
  const reward = randomCard(mulberry32(randomSeed()), set.reward.tier);
  const created = await db.$transaction(async (tx) => {
    const owned = await tx.ownedCard.findMany({ where: { userId: user.id, id: { in: unique } } });
    if (owned.length !== unique.length) throw bad("Some of those cards are not yours");
    for (const o of owned) if (getCard(o.cardId).tier !== set.requires.tier) throw bad(`All cards must be ${set.requires.tier}`);
    const del = await tx.ownedCard.deleteMany({ where: { userId: user.id, id: { in: unique } } });
    if (del.count !== unique.length) throw bad("Those cards were already used");
    await dropFromLineup(tx, user, unique);
    const c = await tx.ownedCard.create({ data: { userId: user.id, cardId: reward.id, source: `set:${set.id}` } });
    await addToRosterIfRoom(tx, user.id, [c.id]);
    await recordEvents(tx, user.id, { set_completed: 1 });
    await recordCollection(tx, user.id);
    return c;
  });
  return json({ card: ownedView(created) });
});
