import { buildSchedule } from "../src/lib/game/season/league";
import { FRANCHISES } from "../src/lib/game/franchises";
for (let season = 1; season <= 6; season++) {
  const t0 = Date.now();
  const g = buildSchedule(season, 1234 + season);
  const counts = new Map<string, number>(), home = new Map<string, number>(), pairs = new Map<string, number>();
  const weekBusy = new Set<string>();
  let dup = 0;
  for (const x of g) {
    counts.set(x.home, (counts.get(x.home) ?? 0) + 1); counts.set(x.away, (counts.get(x.away) ?? 0) + 1);
    home.set(x.home, (home.get(x.home) ?? 0) + 1);
    for (const t of [x.home, x.away]) { const k = t + x.week; if (weekBusy.has(k)) dup++; weekBusy.add(k); }
    const pk = [x.home, x.away].sort().join("-"); pairs.set(pk, (pairs.get(pk) ?? 0) + 1);
  }
  const c = FRANCHISES.map((f) => counts.get(f.id) ?? 0), h = FRANCHISES.map((f) => home.get(f.id) ?? 0);
  const repeatsNonDiv = [...pairs.values()].filter((v) => v > 2).length;
  console.log(`season ${season}: games ${g.length} perTeam ${Math.min(...c)}-${Math.max(...c)} home ${Math.min(...h)}-${Math.max(...h)} weekClashes ${dup} pairs>2 ${repeatsNonDiv} ${Date.now() - t0}ms`);
}
