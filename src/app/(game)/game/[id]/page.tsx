"use client";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Coins } from "@/components/Coins";
import { api } from "@/lib/client/api";
import type { GameResult, PlayerLine, Side } from "@/lib/game/sim/engine";

interface GameRow {
  id: string; kind: string; opponent: string; userScore: number; oppScore: number; result: string; reward: number;
  log: GameResult & { label: string; userSide: Side };
}

const SPEEDS = [{ label: "1×", ms: 900 }, { label: "3×", ms: 300 }, { label: "10×", ms: 80 }];

export default function GameView() {
  const { id } = useParams<{ id: string }>();
  const [game, setGame] = useState<GameRow | null>(null);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [tab, setTab] = useState<"plays" | "drives" | "box">("plays");
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ game: GameRow }>(`/api/games/${id}`).then((d) => setGame(d.game));
  }, [id]);

  const total = game?.log.plays.length ?? 0;
  const done = idx >= total - 1;
  useEffect(() => {
    if (!game || !playing || done) return;
    const t = setInterval(() => setIdx((i) => Math.min(i + 1, total - 1)), SPEEDS[speed].ms);
    return () => clearInterval(t);
  }, [game, playing, speed, done, total]);

  const shownPlays = useMemo(() => (game ? game.log.plays.slice(0, idx + 1).reverse() : []), [game, idx]);
  if (!game) return <div className="text-muted">Loading…</div>;
  const g = game.log;
  const cur = g.plays[idx];
  const finished = done;
  const sides: Side[] = ["away", "home"];
  const qLabel = cur.q > 4 ? "OT" : `Q${cur.q}`;

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted">{g.label}</div>
      <div className="panel overflow-hidden">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 p-5">
          {sides.map((s, i) => (
            <div key={s} className={`flex items-center gap-3 ${i === 1 ? "order-3 flex-row-reverse text-right" : ""}`}>
              <div className="flex h-14 w-14 items-center justify-center rounded-xl text-lg font-black text-white" style={{ background: g[s].color }}>{g[s].abbr}</div>
              <div>
                <div className="font-bold">{g[s].name}{s === g.userSide && <span className="ml-1 text-xs text-accent">(you)</span>}</div>
                <div className="text-xs text-muted">{s === "home" ? "Home" : "Away"}</div>
              </div>
              <div className={`text-5xl font-black tabular-nums ${i === 1 ? "mr-auto" : "ml-auto"}`}>{finished ? g[s].score : cur[s]}</div>
            </div>
          ))}
          <div className="order-2 text-center">
            <div className="text-xs font-bold uppercase text-muted">{finished ? (g.overtime ? "Final / OT" : "Final") : qLabel}</div>
            {!finished && <div className="font-mono text-lg">{cur.clock}</div>}
          </div>
        </div>
        {!finished && cur.down && (
          <div className="border-t border-line bg-panel2 px-5 py-2 text-center text-sm">
            <b>{g[cur.offense].abbr}</b> ball · {ordinal(cur.down)} &amp; {cur.dist} at {cur.spot}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {!finished ? (
            <>
              <button className="btn-ghost" onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
              {SPEEDS.map((s, i) => (
                <button key={s.label} className={`chip ${speed === i ? "border-accent text-white" : "text-muted"}`} onClick={() => setSpeed(i)}>{s.label}</button>
              ))}
              <div className="mx-2 h-1.5 flex-1 rounded bg-black/40">
                <div className="h-full rounded bg-accent" style={{ width: `${(idx / Math.max(1, total - 1)) * 100}%` }} />
              </div>
              <button className="btn-primary" onClick={() => setIdx(total - 1)}>Skip to final</button>
            </>
          ) : (
            <>
              <span className={`text-lg font-black ${game.result === "W" ? "text-good" : game.result === "L" ? "text-bad" : ""}`}>
                {game.result === "W" ? "Victory" : game.result === "L" ? "Defeat" : "Tie"}
              </span>
              <span className="text-sm text-muted">Reward <Coins value={game.reward} /></span>
              <button className="btn-ghost ml-auto" onClick={() => { setIdx(0); setPlaying(true); }}>Replay</button>
            </>
          )}
        </div>
      </div>

      {finished && <LineScore g={g} />}

      <div className="flex gap-2">
        {(["plays", "drives", "box"] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`chip ${tab === k ? "border-accent text-white" : "text-muted"}`}>
            {k === "plays" ? "Play-by-play" : k === "drives" ? "Drives" : "Box score"}
          </button>
        ))}
      </div>

      {tab === "plays" && (
        <div ref={feedRef} className="panel max-h-[520px] divide-y divide-line overflow-y-auto">
          {shownPlays.map((p, i) => (
            <div key={shownPlays.length - i} className={`flex gap-3 px-4 py-2 text-sm ${i === 0 && !finished ? "fade-up bg-panel2" : ""} ${p.kind === "score" ? "font-bold text-gold" : p.kind === "turnover" ? "font-semibold text-red-300" : p.kind === "injury" ? "text-yellow-300" : p.kind === "info" ? "text-muted italic" : ""}`}>
              <span className="w-20 shrink-0 text-xs text-muted">{p.q > 4 ? "OT" : `Q${p.q}`} {p.clock}</span>
              <span className="w-24 shrink-0 text-xs text-muted">{p.down ? `${ordinal(p.down)} & ${p.dist}, ${p.spot}` : ""}</span>
              <span className="w-10 shrink-0 text-xs font-bold" style={{ color: g[p.offense].color === "#111111" ? undefined : undefined }}>{g[p.offense].abbr}</span>
              <span className="flex-1">{p.text}</span>
              <span className="text-xs tabular-nums text-muted">{p.away}-{p.home}</span>
            </div>
          ))}
        </div>
      )}

      {tab === "drives" && (
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10px] uppercase text-muted"><th className="px-3 py-2">Team</th><th>Qtr</th><th>Start</th><th>Plays</th><th>Yds</th><th>Time</th><th>Result</th><th className="text-right pr-3">Score</th></tr></thead>
            <tbody>
              {g.drives.map((d, i) => (
                <tr key={i} className={`border-t border-line ${["Touchdown", "Field goal"].includes(d.result) ? "font-bold" : ""}`}>
                  <td className="px-3 py-1.5">{g[d.offense].abbr}</td><td>{d.q > 4 ? "OT" : d.q}</td><td>{d.start}</td><td>{d.plays}</td><td>{d.yards}</td><td>{d.time}</td><td>{d.result}</td>
                  <td className="pr-3 text-right tabular-nums">{d.away}-{d.home}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "box" && <BoxScore g={g} />}
    </div>
  );
}

function ordinal(n: number) {
  return ["", "1st", "2nd", "3rd", "4th"][n] ?? `${n}th`;
}

function LineScore({ g }: { g: GameResult }) {
  const n = Math.max(g.home.quarters.length, g.away.quarters.length);
  return (
    <div className="panel overflow-x-auto p-3">
      <table className="text-sm">
        <thead><tr className="text-[10px] uppercase text-muted"><th className="w-20 text-left" />{Array.from({ length: n }, (_, i) => <th key={i} className="w-10">{i < 4 ? i + 1 : "OT"}</th>)}<th className="w-12">T</th></tr></thead>
        <tbody>
          {(["away", "home"] as const).map((s) => (
            <tr key={s}><td className="font-bold">{g[s].abbr}</td>{Array.from({ length: n }, (_, i) => <td key={i} className="text-center tabular-nums">{g[s].quarters[i] ?? 0}</td>)}<td className="text-center font-black tabular-nums">{g[s].score}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BoxScore({ g }: { g: GameResult }) {
  const lines = Object.values(g.players);
  const ts = g.teamStats;
  const top = (side: Side, filter: (p: PlayerLine) => boolean, sort: (p: PlayerLine) => number) => lines.filter((p) => p.team === side && filter(p)).sort((a, b) => sort(b) - sort(a));
  const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return (
    <div className="space-y-4">
      <div className="panel overflow-x-auto p-3">
        <table className="w-full text-sm">
          <thead><tr className="text-[10px] uppercase text-muted"><th className="text-left">Team stats</th><th>{g.away.abbr}</th><th>{g.home.abbr}</th></tr></thead>
          <tbody>
            {([["Total yards", "yards"], ["Passing", "passYds"], ["Rushing", "rushYds"], ["First downs", "firstDowns"], ["Turnovers", "turnovers"], ["Plays", "plays"]] as const).map(([l, k]) => (
              <tr key={k} className="border-t border-line"><td className="py-1">{l}</td><td className="text-center tabular-nums">{ts.away[k]}</td><td className="text-center tabular-nums">{ts.home[k]}</td></tr>
            ))}
            <tr className="border-t border-line"><td className="py-1">Possession</td><td className="text-center tabular-nums">{mins(ts.away.top)}</td><td className="text-center tabular-nums">{mins(ts.home.top)}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(["away", "home"] as const).map((side) => (
          <div key={side} className="panel space-y-3 p-3 text-sm">
            <div className="font-black">{g[side].name}</div>
            <StatTable title="Passing" cols={["C/ATT", "YDS", "TD", "INT", "SCK"]}
              rows={top(side, (p) => !!p.passAtt, (p) => p.passYds ?? 0).map((p) => [p.name, `${p.passCmp ?? 0}/${p.passAtt}`, p.passYds ?? 0, p.passTd ?? 0, p.passInt ?? 0, p.sacked ?? 0])} />
            <StatTable title="Rushing" cols={["CAR", "YDS", "AVG", "TD"]}
              rows={top(side, (p) => !!p.rushAtt, (p) => p.rushYds ?? 0).map((p) => [p.name, p.rushAtt!, p.rushYds ?? 0, ((p.rushYds ?? 0) / p.rushAtt!).toFixed(1), p.rushTd ?? 0])} />
            <StatTable title="Receiving" cols={["REC", "TGT", "YDS", "TD"]}
              rows={top(side, (p) => !!p.tgt, (p) => p.recYds ?? 0).map((p) => [p.name, p.rec ?? 0, p.tgt!, p.recYds ?? 0, p.recTd ?? 0])} />
            <StatTable title="Defense" cols={["TKL", "SCK", "INT", "PD"]}
              rows={top(side, (p) => !!(p.tkl || p.sck || p.defInt || p.pd), (p) => (p.tkl ?? 0) + 3 * (p.sck ?? 0) + 4 * (p.defInt ?? 0)).slice(0, 8).map((p) => [p.name, p.tkl ?? 0, p.sck ?? 0, p.defInt ?? 0, p.pd ?? 0])} />
            <StatTable title="Kicking" cols={["FG", "LNG", "XP", "PUNTS", "AVG"]}
              rows={top(side, (p) => !!(p.fga || p.xpa || p.punts), () => 0).map((p) => [p.name, `${p.fgm ?? 0}/${p.fga ?? 0}`, p.fgLong ?? "-", `${p.xpm ?? 0}/${p.xpa ?? 0}`, p.punts ?? 0, p.punts ? ((p.puntYds ?? 0) / p.punts).toFixed(1) : "-"])} />
          </div>
        ))}
      </div>
      {g.injuries.length > 0 && (
        <div className="panel p-3 text-sm">
          <div className="mb-1 font-black">Injuries</div>
          {g.injuries.map((i) => (
            <div key={i.key}>{g[i.team].abbr} · {i.name}: {i.note}, out {i.weeks >= 18 ? "for the season" : `${i.weeks} week${i.weeks > 1 ? "s" : ""}`}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatTable({ title, cols, rows }: { title: string; cols: string[]; rows: (string | number)[][] }) {
  if (!rows.length) return null;
  return (
    <table className="w-full">
      <thead><tr className="text-[10px] uppercase text-muted"><th className="text-left">{title}</th>{cols.map((c) => <th key={c} className="text-right">{c}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className={`py-0.5 ${j ? "text-right tabular-nums" : "truncate"}`}>{v}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
