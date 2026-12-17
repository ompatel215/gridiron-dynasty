import { SIM_TUNING, simulateGame } from "../src/lib/game/sim/engine";
import { cpuTeamSheet } from "../src/lib/game/teams";
import { FRANCHISES } from "../src/lib/game/franchises";
const combos = [[0.4, 2], [0.4, 2.5], [0.36, 2.5], [0.45, 2.2]];
for (const [c, f] of combos) {
  SIM_TUNING.COMPRESS = c; SIM_TUNING.FORM_SD = f;
  let shut = 0, n = 0, margin = 0, blow = 0, pts = 0;
  for (let i = 0; i < 300; i++) {
    const g = simulateGame(cpuTeamSheet(FRANCHISES[i % 32].id, -14), cpuTeamSheet(FRANCHISES[(i * 5 + 3) % 32].id, -14), { seed: i + 99, injuries: false });
    n += 2; pts += g.home.score + g.away.score;
    if (g.home.score === 0) shut++; if (g.away.score === 0) shut++;
    margin += Math.abs(g.home.score - g.away.score); if (Math.abs(g.home.score - g.away.score) >= 28) blow++;
  }
  const ups: string[] = [];
  for (const gap of [10, 20]) {
    let l = 0;
    for (let i = 0; i < 300; i++) { const A = cpuTeamSheet("DAL", gap), B = cpuTeamSheet("DAL", 0); const g = simulateGame(i % 2 ? A : B, i % 2 ? B : A, { seed: 5000 + i, injuries: false }); const sa = i % 2 ? g.home.score : g.away.score, sb = i % 2 ? g.away.score : g.home.score; if (sa < sb) l++; }
    ups.push(`+${gap}: ${(100 * l / 300).toFixed(0)}%`);
  }
  console.log(`compress ${c} form ${f}: pts/team ${(pts / n).toFixed(1)} shutouts ${(100 * shut / n).toFixed(1)}% avgMargin ${(margin / (n / 2)).toFixed(1)} blowouts(28+) ${(100 * blow / (n / 2)).toFixed(1)}%  upsets ${ups.join(" ")}`);
}
