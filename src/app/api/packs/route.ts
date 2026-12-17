import { TIERS } from "@/lib/game/config";
import { PACKS, expectedValue } from "@/lib/game/packs";
import { json, withUser } from "@/lib/server/http";

export const GET = withUser(async () => {
  return json({
    packs: PACKS.map((p) => {
      // Chance that at least one card of each tier appears in the pack.
      const atLeastOne: Record<string, number> = {};
      for (const t of TIERS) {
        let none = 1;
        for (const s of p.slots) none *= Math.pow(1 - (s.odds[t] ?? 0) / 100, s.count);
        if (none < 1) atLeastOne[t] = Math.round((1 - none) * 10000) / 100;
      }
      return { ...p, cardCount: p.slots.reduce((s, x) => s + x.count, 0), atLeastOne, expectedValue: expectedValue(p) };
    }),
  });
});
