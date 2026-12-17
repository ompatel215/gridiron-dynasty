import { CHALLENGES, periodKey, type ChallengeEvent } from "../game/challenges";
import type { Tx } from "./db";

export type EventCounts = Partial<Record<ChallengeEvent, number>>;

/** Advance every challenge listening to these events. */
export async function recordEvents(tx: Tx, userId: string, events: EventCounts) {
  for (const c of CHALLENGES) {
    const v = events[c.event];
    if (!v) continue;
    const key = periodKey(c.period);
    const where = { userId_challengeId_periodKey: { userId, challengeId: c.id, periodKey: key } };
    const cur = await tx.challengeProgress.findUnique({ where });
    if (cur?.claimed) continue;
    const progress = c.mode === "max" ? Math.max(cur?.progress ?? 0, v) : (cur?.progress ?? 0) + v;
    await tx.challengeProgress.upsert({
      where,
      create: { userId, challengeId: c.id, periodKey: key, progress: Math.min(progress, c.target) },
      update: { progress: Math.min(progress, c.target) },
    });
  }
}

/** Collection-based milestones (size, elite/legend owned). */
export async function recordCollection(tx: Tx, userId: string) {
  const { getCard } = await import("../game/catalog");
  const owned = await tx.ownedCard.findMany({ where: { userId }, select: { cardId: true } });
  let elite = 0;
  let legend = 0;
  for (const o of owned) {
    const t = getCard(o.cardId).tier;
    if (t === "elite") elite++;
    if (t === "legend") legend++;
  }
  await recordEvents(tx, userId, { collection_size: owned.length, own_elite: elite + legend > 0 ? 1 : 0, own_legend: legend > 0 ? 1 : 0 });
}
