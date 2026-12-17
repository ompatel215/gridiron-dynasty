import { CARDS, CARDS_BY_TIER } from "../src/lib/game/catalog";
import { TIERS } from "../src/lib/game/config";
console.log("total cards", CARDS.length);
for (const t of TIERS) {
  const cs = CARDS_BY_TIER[t];
  const v = cs.map((c) => c.value).sort((a, b) => a - b);
  const o = cs.map((c) => c.ovr);
  console.log(t.padEnd(7), String(cs.length).padStart(5), "ovr", Math.min(...o), "-", Math.max(...o),
    " value min", v[0], "p10", v[Math.floor(v.length * 0.1)], "median", v[Math.floor(v.length / 2)], "p90", v[Math.floor(v.length * 0.9)], "max", v[v.length - 1]);
}
const sample = CARDS.filter((c) => c.pos === "WR" && c.tier === "gold").slice(0, 3);
for (const c of sample) console.log(c.name, c.pos, c.ovr, c.value, JSON.stringify(c.attrs));
