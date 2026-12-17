import { FRANCHISES } from "../src/lib/game/franchises";
import { simulateGame } from "../src/lib/game/sim/engine";
import { cpuTeamSheet } from "../src/lib/game/teams";

const N = Number(process.argv[2] ?? 400);
let pts = 0, games = 0, cmp = 0, att = 0, passY = 0, rushY = 0, rushA = 0, sacks = 0, ints = 0, ties = 0, ot = 0, plays = 0, inj = 0, fgm = 0, fga = 0;
for (let i = 0; i < N; i++) {
  const a = FRANCHISES[i % 32].id, b = FRANCHISES[(i * 7 + 3) % 32].id;
  if (a === b) continue;
  const g = simulateGame(cpuTeamSheet(a), cpuTeamSheet(b), { seed: i + 1 });
  games++;
  pts += g.home.score + g.away.score;
  if (g.home.score === g.away.score) ties++;
  if (g.overtime) ot++;
  inj += g.injuries.length;
  for (const s of ["home", "away"] as const) { passY += g.teamStats[s].passYds; rushY += g.teamStats[s].rushYds; plays += g.teamStats[s].plays; }
  for (const p of Object.values(g.players)) { cmp += p.passCmp ?? 0; att += p.passAtt ?? 0; rushA += p.rushAtt ?? 0; sacks += p.sck ?? 0; ints += p.defInt ?? 0; fgm += p.fgm ?? 0; fga += p.fga ?? 0; }
}
const per = (x: number) => (x / games / 2).toFixed(1);
console.log(`games ${games}  pts/team ${per(pts)}  plays/team ${per(plays)}  ties ${ties} OT ${ot}`);
console.log(`cmp% ${(100 * cmp / att).toFixed(1)}  att ${per(att)} passYds ${per(passY)}  rushAtt ${per(rushA)} rushYds ${per(rushY)} ypc ${(rushY / rushA).toFixed(2)}`);
console.log(`sacks ${per(sacks)}  ints ${per(ints)}  FG ${fgm}/${fga}  injuries/game ${(inj / games).toFixed(2)}`);

// Upset rates by rating gap: same franchise roster at different offsets.
const base = "DAL";
for (const [hi, lo] of [[0, 0], [5, 0], [10, 0], [15, 0], [20, 0]]) {
  let w = 0, l = 0, t = 0;
  for (let i = 0; i < 300; i++) {
    const A = cpuTeamSheet(base, hi), B = cpuTeamSheet(base, lo);
    const homeIsA = i % 2 === 0;
    const g = simulateGame(homeIsA ? A : B, homeIsA ? B : A, { seed: 1000 + i });
    const sa = homeIsA ? g.home.score : g.away.score, sb = homeIsA ? g.away.score : g.home.score;
    if (sa > sb) w++; else if (sa < sb) l++; else t++;
  }
  console.log(`+${hi - lo} OVR gap: stronger team W ${w} L ${l} T ${t}  (${(100 * l / 300).toFixed(1)}% upsets)  ovr ${cpuTeamSheet(base, hi).ratings.overall} vs ${cpuTeamSheet(base, lo).ratings.overall}`);
}
// Unbalanced: great offense / bad defense vs the reverse
