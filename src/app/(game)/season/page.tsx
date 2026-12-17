"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { api } from "@/lib/client/api";
import { CONFERENCE_NAMES, FRANCHISE_BY_ID } from "@/lib/game/franchises";

interface SchedRow { id: string; week: number; label: string; home: boolean; opponent: string; opponentId: string; opponentRating?: number; played: boolean; userScore?: number; oppScore?: number; gameId?: string }
interface TeamRow { id: string; name: string; user: boolean; rating: number; w: number; l: number; t: number; pf: number; pa: number; streak: string; divW: number; divL: number }
interface SeasonData {
  difficulties: Record<string, { label: string; cpuOffset: number; rewardMult: number }>;
  team: { name: string; ratings: { overall: number; offense: number; defense: number } };
  season: null | {
    id: string; number: number; difficulty: string; status: string; phase: string; week: number; earned: number;
    champion: string | null; userEliminated: boolean; userFranchise: string;
    schedule: SchedRow[];
    divisions: { conf: "AC" | "NC"; div: string; teams: TeamRow[] }[];
    seeds: Record<string, { id: string; name: string; user: boolean }[]> | null;
    playoffGames: { round: string; home: string; away: string; homeScore?: number; awayScore?: number; played: boolean; user: boolean; gameId?: string }[];
  };
}
interface Played { gameId: string; label: string; opponent: string; userScore: number; oppScore: number; result: string; reward: number }

export default function SeasonPage() {
  const { refresh, toast } = useMe();
  const [data, setData] = useState<SeasonData | null>(null);
  const [difficulty, setDifficulty] = useState("rookie");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ played: Played[]; messages: string[] } | null>(null);
  const [tab, setTab] = useState<"schedule" | "standings" | "playoffs">("schedule");

  const load = useCallback(() => api<SeasonData>("/api/season").then(setData), []);
  useEffect(() => {
    load();
  }, [load]);

  const start = async () => {
    setBusy(true);
    try {
      await api("/api/season/start", { body: { difficulty } });
      setLast(null);
      await load();
      refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };
  const advance = async (mode: "week" | "season") => {
    setBusy(true);
    try {
      const d = await api<{ played: Played[]; messages: string[] }>("/api/season/advance", { body: { mode } });
      setLast(d);
      await load();
      refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <div className="text-muted">Loading…</div>;
  const s = data.season;
  const active = s?.status === "active";
  const record = s ? s.schedule.filter((g) => g.played && g.label.startsWith("Week")) : [];
  const w = record.filter((g) => g.userScore! > g.oppScore!).length;
  const l = record.filter((g) => g.userScore! < g.oppScore!).length;
  const t = record.filter((g) => g.userScore === g.oppScore).length;
  const next = s?.schedule.find((g) => !g.played);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">Season{s ? ` ${s.number}` : ""}</h1>
          {s && (
            <p className="text-muted">
              {data.difficulties[s.difficulty]?.label} difficulty · Record {w}-{l}{t ? `-${t}` : ""} · Earned <Coins value={s.earned} />
            </p>
          )}
        </div>
        {active && (
          <div className="flex gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => advance("week")}>
              {busy ? "Simulating…" : s.phase === "playoffs" ? (s.userEliminated ? "Finish playoffs" : "Play playoff game") : next && next.week === s.week ? `Play week ${s.week}` : `Sim week ${s.week} (bye)`}
            </button>
            <button className="btn-ghost" disabled={busy} onClick={() => advance("season")}>Sim to end of season</button>
          </div>
        )}
      </div>

      {(!s || !active) && (
        <div className="panel space-y-4 p-5">
          {s?.champion && (
            <div className="rounded-lg bg-panel2 p-4">
              <div className="text-xs font-bold uppercase text-muted">Season {s.number} champion</div>
              <div className="text-2xl font-black text-gold">{s.champion}</div>
            </div>
          )}
          <div className="text-lg font-black">Start a new season</div>
          <p className="text-sm text-muted">
            Your team ({data.team.ratings.overall} OVR) plays a 17-game schedule in its division against CPU franchises. Higher difficulty makes every opponent stronger and multiplies your coin rewards.
          </p>
          <div className="grid gap-3 sm:grid-cols-4">
            {Object.entries(data.difficulties).map(([k, d]) => (
              <button key={k} onClick={() => setDifficulty(k)}
                className={`rounded-lg border p-3 text-left transition ${difficulty === k ? "border-accent bg-accent/15" : "border-line bg-panel2 hover:border-accent/60"}`}>
                <div className="font-black">{d.label}</div>
                <div className="text-xs text-muted">Opponents {d.cpuOffset >= 0 ? "+" : ""}{d.cpuOffset} OVR</div>
                <div className="text-xs text-gold">Rewards ×{d.rewardMult}</div>
              </button>
            ))}
          </div>
          <button className="btn-primary" disabled={busy} onClick={start}>Start season</button>
        </div>
      )}

      {last && (last.played.length > 0 || last.messages.length > 0) && (
        <div className="panel fade-up space-y-2 p-4">
          {last.played.slice(-6).map((p) => (
            <div key={p.gameId} className="flex items-center gap-3">
              <span className={`text-2xl font-black ${p.result === "W" ? "text-good" : p.result === "L" ? "text-bad" : "text-muted"}`}>{p.result}</span>
              <div className="flex-1">
                <div className="font-bold">{p.label}: {p.userScore}-{p.oppScore} vs {p.opponent}</div>
                <div className="text-xs text-muted">Reward <Coins value={p.reward} /></div>
              </div>
              <Link href={`/game/${p.gameId}`} className="btn-ghost">Watch / box score</Link>
            </div>
          ))}
          {last.played.length > 6 && <div className="text-xs text-muted">…and {last.played.length - 6} earlier games (see schedule)</div>}
          {last.messages.map((m, i) => <div key={i} className="text-sm font-semibold text-gold">{m}</div>)}
        </div>
      )}

      {s && (
        <>
          <div className="flex gap-2">
            {(["schedule", "standings", "playoffs"] as const).map((k) => (
              <button key={k} onClick={() => setTab(k)} className={`chip capitalize ${tab === k ? "border-accent text-white" : "text-muted"}`}>{k}</button>
            ))}
          </div>

          {tab === "schedule" && (
            <div className="panel divide-y divide-line">
              {s.schedule.map((g) => {
                const res = g.played ? (g.userScore! > g.oppScore! ? "W" : g.userScore! < g.oppScore! ? "L" : "T") : null;
                const f = FRANCHISE_BY_ID[g.opponentId];
                return (
                  <div key={g.id} className={`flex items-center gap-3 px-4 py-2 text-sm ${!g.played && next?.id === g.id ? "bg-accent/10" : ""}`}>
                    <span className="w-36 text-muted">{g.label}</span>
                    <span className="w-6 text-muted">{g.home ? "vs" : "@"}</span>
                    <span className="h-3 w-3 rounded-full" style={{ background: f?.primary }} />
                    <span className="flex-1">{g.opponent} <span className="text-xs text-muted">({g.opponentRating} OVR)</span></span>
                    {res ? (
                      <>
                        <span className={`font-black ${res === "W" ? "text-good" : res === "L" ? "text-bad" : "text-muted"}`}>{res}</span>
                        <span className="w-14 tabular-nums">{g.userScore}-{g.oppScore}</span>
                        {g.gameId ? <Link className="text-xs text-accent hover:underline" href={`/game/${g.gameId}`}>Box score</Link> : <span className="w-14" />}
                      </>
                    ) : <span className="text-xs text-muted">Upcoming</span>}
                  </div>
                );
              })}
            </div>
          )}

          {tab === "standings" && (
            <div className="grid gap-4 md:grid-cols-2">
              {s.divisions.map((d) => (
                <div key={d.conf + d.div} className="panel p-3">
                  <div className="mb-2 text-sm font-black">{CONFERENCE_NAMES[d.conf]} {d.div}</div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-[10px] uppercase text-muted">
                        <th>Team</th><th className="text-right">W-L-T</th><th className="text-right">Div</th><th className="text-right">PF</th><th className="text-right">PA</th><th className="text-right">Strk</th><th className="text-right">OVR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.teams.map((t) => (
                        <tr key={t.id} className={`border-t border-line ${t.user ? "font-bold text-accent" : ""}`}>
                          <td className="py-1">{t.name}</td>
                          <td className="text-right tabular-nums">{t.w}-{t.l}{t.t ? `-${t.t}` : ""}</td>
                          <td className="text-right tabular-nums text-muted">{t.divW}-{t.divL}</td>
                          <td className="text-right tabular-nums">{t.pf}</td>
                          <td className="text-right tabular-nums">{t.pa}</td>
                          <td className="text-right text-muted">{t.streak}</td>
                          <td className="text-right tabular-nums text-muted">{t.rating}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {tab === "playoffs" && (
            <div className="space-y-4">
              {!s.seeds && <div className="panel p-4 text-muted">Seven teams from each conference make the playoffs after week 18: four division winners and three wild cards. The #1 seed gets a bye.</div>}
              {s.seeds && (
                <div className="grid gap-4 md:grid-cols-2">
                  {Object.entries(s.seeds).map(([conf, teams]) => (
                    <div key={conf} className="panel p-3">
                      <div className="mb-2 text-sm font-black">{CONFERENCE_NAMES[conf as "AC" | "NC"]} seeds</div>
                      {teams.map((t, i) => (
                        <div key={t.id} className={`text-sm ${t.user ? "font-bold text-accent" : ""}`}>#{i + 1} {t.name}</div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              {["Wild Card", "Divisional Round", "Conference Championship", "Championship Bowl"].map((round) => {
                const games = s.playoffGames.filter((g) => g.round === round);
                if (!games.length) return null;
                return (
                  <div key={round} className="panel p-3">
                    <div className="mb-2 text-sm font-black">{round}</div>
                    {games.map((g, i) => (
                      <div key={i} className={`flex items-center gap-3 text-sm ${g.user ? "font-bold text-accent" : ""}`}>
                        <span className="flex-1">{g.away} @ {g.home}</span>
                        {g.played ? <span className="tabular-nums">{g.awayScore}-{g.homeScore}</span> : <span className="text-muted">Upcoming</span>}
                        {g.gameId && <Link className="text-xs text-accent hover:underline" href={`/game/${g.gameId}`}>Box score</Link>}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
