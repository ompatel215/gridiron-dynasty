import { getCard } from "@/lib/game/catalog";
import { buildTeamSheet, cardsToRoster, type Lineup } from "@/lib/game/lineup";
import { LINEUP_SLOTS, ROSTER_MAX, SLOT_POSITIONS, type Slot } from "@/lib/game/positions";
import { db } from "@/lib/server/db";
import { bad, body, json, withUser } from "@/lib/server/http";
import { ownedView, parseLineup, userTeamMeta } from "@/lib/server/team";

export const GET = withUser(async (user) => {
  const owned = await db.ownedCard.findMany({ where: { userId: user.id } });
  const rosterCards = owned.filter((o) => o.onRoster);
  const lineup = parseLineup(user);
  const sheet = buildTeamSheet(userTeamMeta(user), cardsToRoster(rosterCards), lineup);
  return json({
    lineup,
    slots: LINEUP_SLOTS,
    rosterMax: ROSTER_MAX,
    cards: owned.map(ownedView),
    // who actually starts after injuries / holes are filled automatically
    effective: Object.fromEntries(Object.entries(sheet.starters).map(([s, p]) => [s, { key: p.key, name: p.name, ovr: p.ovr, replacement: !!p.replacement }])),
    ratings: sheet.ratings,
    chemistry: sheet.chemistry,
  });
});

export const PUT = withUser(async (user, req) => {
  const { lineup, roster } = await body<{ lineup: Lineup; roster: string[] }>(req);
  if (!Array.isArray(roster) || roster.length > ROSTER_MAX) throw bad(`Roster can hold at most ${ROSTER_MAX} players`);
  const rosterSet = new Set(roster);
  const owned = await db.ownedCard.findMany({ where: { userId: user.id, id: { in: roster } } });
  if (owned.length !== rosterSet.size) throw bad("Roster contains cards you don't own");
  const byId = new Map(owned.map((o) => [o.id, o]));
  const seenPlayers = new Set<string>();
  for (const id of roster) {
    const pid = getCard(byId.get(id)!.cardId).playerId;
    if (seenPlayers.has(pid)) throw bad(`${getCard(byId.get(id)!.cardId).name} is on your roster twice`);
    seenPlayers.add(pid);
  }
  const clean: Lineup = {};
  const usedInLineup = new Set<string>();
  for (const [slot, id] of Object.entries(lineup ?? {}) as [Slot, string][]) {
    if (!id) continue;
    if (!SLOT_POSITIONS[slot]) throw bad(`Unknown slot ${slot}`);
    const o = byId.get(id);
    if (!o) throw bad("Every starter must be on the roster");
    const c = getCard(o.cardId);
    if (!SLOT_POSITIONS[slot].includes(c.pos)) throw bad(`${c.name} (${c.pos}) can't play ${slot}`);
    if (usedInLineup.has(id)) throw bad(`${c.name} is in two slots`);
    usedInLineup.add(id);
    clean[slot] = id;
  }
  await db.$transaction([
    db.ownedCard.updateMany({ where: { userId: user.id }, data: { onRoster: false } }),
    db.ownedCard.updateMany({ where: { userId: user.id, id: { in: roster } }, data: { onRoster: true } }),
    db.user.update({ where: { id: user.id }, data: { lineup: JSON.stringify(clean) } }),
  ]);
  return json({ ok: true });
});
