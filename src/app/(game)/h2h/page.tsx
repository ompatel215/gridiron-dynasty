"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { api } from "@/lib/client/api";
import { H2H_REWARDS } from "@/lib/game/config";

interface Result { gameId: string; userScore: number; oppScore: number; result: string; reward: number }

export default function HeadToHead() {
  const { refresh, toast } = useMe();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<{ username: string; teamName: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(Result & { username: string }) | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => api<{ users: { username: string; teamName: string }[] }>(`/api/users/search?q=${encodeURIComponent(q.trim())}`).then((d) => setUsers(d.users)), 200);
    return () => clearTimeout(t);
  }, [q]);

  const play = async (username: string) => {
    setBusy(true);
    try {
      const d = await api<Result>("/api/h2h", { body: { username } });
      setResult({ ...d, username });
      refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-black">Head-to-Head</h1>
        <p className="text-muted">
          Find a friend by username and simulate your current team against theirs. No injuries, and their account isn&apos;t affected.
          You earn <Coins value={H2H_REWARDS.win} /> for a win and <Coins value={H2H_REWARDS.loss} /> for a loss, for your first {H2H_REWARDS.dailyRewardedGames} games each day.
        </p>
      </div>
      <input className="input w-full" placeholder="Search username…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="panel divide-y divide-line">
        {(q.trim().length < 2 || users.length === 0) && <div className="p-4 text-sm text-muted">{q.trim().length < 2 ? "Type at least 2 characters." : "No players found."}</div>}
        {(q.trim().length < 2 ? [] : users).map((u) => (
          <div key={u.username} className="flex items-center gap-3 p-3">
            <div className="flex-1">
              <div className="font-bold">@{u.username}</div>
              <div className="text-xs text-muted">{u.teamName}</div>
            </div>
            <button className="btn-primary" disabled={busy} onClick={() => play(u.username)}>Play</button>
          </div>
        ))}
      </div>
      {result && (
        <div className="panel fade-up flex items-center gap-4 p-4">
          <span className={`text-3xl font-black ${result.result === "W" ? "text-good" : "text-bad"}`}>{result.result}</span>
          <div className="flex-1">
            <div className="font-bold">{result.userScore}-{result.oppScore} vs @{result.username}</div>
            <div className="text-xs text-muted">Reward <Coins value={result.reward} /></div>
          </div>
          <Link href={`/game/${result.gameId}`} className="btn-ghost">Watch / box score</Link>
        </div>
      )}
    </div>
  );
}
