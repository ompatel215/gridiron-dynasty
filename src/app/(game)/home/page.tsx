"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PackOpening } from "@/components/PackOpening";
import { useMe } from "@/components/MeProvider";
import { api } from "@/lib/client/api";
import type { OwnedView } from "@/lib/client/types";

interface GameRow { id: string; kind: string; week: number | null; opponent: string; home: boolean; userScore: number; oppScore: number; result: string; reward: number }
type Ratings = { overall: number; offense: number; defense: number; special: number };

export default function Home() {
  const { me, refresh, toast } = useMe();
  const [games, setGames] = useState<GameRow[]>([]);
  const [ratings, setRatings] = useState<Ratings | null>(null);
  const [opening, setOpening] = useState<OwnedView[] | null>(null);

  const load = () => {
    api<{ games: GameRow[] }>("/api/games").then((d) => setGames(d.games));
    api<{ ratings: Ratings }>("/api/team").then((d) => setRatings(d.ratings));
  };
  useEffect(load, []);

  if (!me) return null;
  const steps = [
    { done: me.starterOpened, label: "Open your free starter pack", href: null as string | null },
    { done: me.tutorialStep >= 1, label: "Look over your lineup on My Team", href: "/team" },
    { done: me.hasSeason, label: "Start a season (Rookie is a good first pick)", href: "/season" },
    { done: me.gamesPlayed > 0, label: "Play your first game", href: "/season" },
    { done: me.packsOpened > 0, label: "Spend your coins on a pack in the Store", href: "/packs" },
  ];
  const tutorialDone = steps.every((s) => s.done);
  const nextStep = steps.findIndex((s) => !s.done);

  const openStarter = async () => {
    try {
      const d = await api<{ cards: OwnedView[] }>("/api/packs/starter", { body: {} });
      setOpening(d.cards);
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm text-muted">Welcome back, @{me.username}</div>
          <h1 className="text-3xl font-black">{me.team?.name}</h1>
        </div>
        {ratings && me.starterOpened && (
          <div className="flex gap-3">
            {(["overall", "offense", "defense", "special"] as const).map((k) => (
              <div key={k} className="panel px-4 py-2 text-center">
                <div className="text-2xl font-black tabular-nums">{ratings[k]}</div>
                <div className="text-[10px] font-bold uppercase text-muted">{k === "special" ? "Special teams" : k}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!tutorialDone && (
        <div className="panel border-accent/50 p-5">
          <div className="mb-3 text-lg font-black">Getting started</div>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={i} className="flex min-h-9 items-center gap-3">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${s.done ? "bg-good text-black" : "bg-panel2 text-muted"}`}>{s.done ? "✓" : i + 1}</span>
                <span className={s.done ? "text-muted line-through" : i === nextStep ? "font-semibold" : ""}>{s.label}</span>
                {i === nextStep && i === 0 && <button className="btn-good ml-auto" onClick={openStarter}>Open starter pack</button>}
                {i === nextStep && s.href && <Link className="btn-primary ml-auto" href={s.href}>Go</Link>}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/season" className="panel p-5 transition hover:border-accent">
          <div className="text-xs font-bold uppercase text-muted">Season</div>
          <div className="mt-1 text-xl font-black">Play your schedule</div>
          <p className="mt-1 text-sm text-muted">17 games, 18 weeks, 14-team playoffs. Win coins every week.</p>
        </Link>
        <Link href="/packs" className="panel p-5 transition hover:border-accent">
          <div className="text-xs font-bold uppercase text-muted">Store</div>
          <div className="mt-1 text-xl font-black">Open packs</div>
          <p className="mt-1 text-sm text-muted">From 2,000 to 200,000 coins. Odds are listed on every pack.</p>
        </Link>
        <Link href="/challenges" className="panel p-5 transition hover:border-accent">
          <div className="text-xs font-bold uppercase text-muted">Challenges</div>
          <div className="mt-1 text-xl font-black">Daily, weekly and milestones</div>
          <p className="mt-1 text-sm text-muted">Claim coin rewards for what you do anyway.</p>
        </Link>
      </div>

      <div className="panel p-5">
        <div className="mb-3 text-lg font-black">Recent games</div>
        {games.length === 0 ? (
          <div className="text-sm text-muted">No games yet.</div>
        ) : (
          <div className="divide-y divide-line">
            {games.map((g) => (
              <Link key={g.id} href={`/game/${g.id}`} className="flex items-center gap-3 px-1 py-2 text-sm hover:bg-panel2">
                <span className={`w-6 text-center font-black ${g.result === "W" ? "text-good" : g.result === "L" ? "text-bad" : "text-muted"}`}>{g.result}</span>
                <span className="w-14 font-bold tabular-nums">{g.userScore}-{g.oppScore}</span>
                <span className="text-muted">{g.home ? "vs" : "@"}</span>
                <span className="flex-1 truncate">{g.opponent}</span>
                <span className="text-xs text-muted">{g.kind === "h2h" ? "Head-to-head" : g.kind === "playoff" ? "Playoffs" : `Week ${g.week}`}</span>
                <span className="w-14 text-right text-xs text-gold">+{g.reward}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {opening && (
        <PackOpening cards={opening} title="Starter Pack" color="#2f7de1" onClose={() => { setOpening(null); refresh(); load(); }} />
      )}
    </div>
  );
}
