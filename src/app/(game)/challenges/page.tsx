"use client";
import { useEffect, useState } from "react";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { api } from "@/lib/client/api";
import type { ChallengeDef } from "@/lib/game/challenges";

type Row = ChallengeDef & { progress: number; claimed: boolean };

export default function Challenges() {
  const { setCoins, toast } = useMe();
  const [rows, setRows] = useState<Row[]>([]);
  const load = () => api<{ challenges: Row[] }>("/api/challenges").then((d) => setRows(d.challenges));
  useEffect(() => {
    load();
  }, []);

  const claim = async (c: Row) => {
    try {
      const d = await api<{ coins: number }>("/api/challenges/claim", { body: { challengeId: c.id } });
      setCoins(d.coins);
      toast(`+${c.reward.toLocaleString()} coins`, "good");
      load();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">Challenges</h1>
      {([["daily", "Daily", "Resets every day at midnight UTC"], ["weekly", "Weekly", "Resets every Monday"], ["milestone", "Milestones", "One-time rewards"]] as const).map(([period, title, sub]) => (
        <div key={period} className="space-y-2">
          <div className="flex items-baseline gap-2"><h2 className="text-xl font-black">{title}</h2><span className="text-xs text-muted">{sub}</span></div>
          <div className="grid gap-3 md:grid-cols-2">
            {rows.filter((r) => r.period === period).map((r) => {
              const done = r.progress >= r.target;
              return (
                <div key={r.id} className={`panel flex items-center gap-4 p-4 ${r.claimed ? "opacity-50" : ""}`}>
                  <div className="flex-1">
                    <div className="font-bold">{r.title}</div>
                    <div className="mt-2 h-2 rounded bg-black/40">
                      <div className={`h-full rounded ${done ? "bg-good" : "bg-accent"}`} style={{ width: `${Math.min(100, (r.progress / r.target) * 100)}%` }} />
                    </div>
                    <div className="mt-1 text-xs text-muted tabular-nums">{r.progress.toLocaleString()} / {r.target.toLocaleString()}</div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Coins value={r.reward} />
                    {r.claimed ? <span className="text-xs text-muted">Claimed</span> : <button className="btn-good" disabled={!done} onClick={() => claim(r)}>Claim</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
