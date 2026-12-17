"use client";
import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { PackOpening } from "@/components/PackOpening";
import { PlayerCard, TierPill } from "@/components/PlayerCard";
import { api } from "@/lib/client/api";
import type { OwnedView } from "@/lib/client/types";
import type { SetDef } from "@/lib/game/sets";

export default function Sets() {
  const { toast, refresh } = useMe();
  const [sets, setSets] = useState<SetDef[]>([]);
  const [cards, setCards] = useState<OwnedView[]>([]);
  const [active, setActive] = useState<SetDef | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [reward, setReward] = useState<OwnedView | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<{ cards: OwnedView[] }>("/api/collection").then((d) => setCards(d.cards));
  useEffect(() => {
    api<{ sets: SetDef[] }>("/api/sets").then((d) => setSets(d.sets));
    load();
  }, []);

  const eligible = useMemo(
    () => (active ? cards.filter((c) => c.card.tier === active.requires.tier).sort((a, b) => Number(a.inLineup) - Number(b.inLineup) || a.card.value - b.card.value) : []),
    [active, cards],
  );

  const autoPick = () => setPicked(eligible.filter((c) => !c.inLineup).slice(0, active!.requires.count).map((c) => c.id));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < active!.requires.count ? [...p, id] : p));

  const submit = async () => {
    if (!active) return;
    const starters = cards.filter((c) => picked.includes(c.id) && c.inLineup).length;
    if (starters && !confirm(`${starters} of these are starters. Use them anyway?`)) return;
    setBusy(true);
    try {
      const d = await api<{ card: OwnedView }>("/api/sets/complete", { body: { setId: active.id, ids: picked } });
      setReward(d.card);
      setPicked([]);
      load();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Sets</h1>
        <p className="text-muted">Turn cards you don&apos;t need into a better random player. Sets can be completed as many times as you like.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sets.map((s) => {
          const have = cards.filter((c) => c.card.tier === s.requires.tier).length;
          return (
            <button key={s.id} onClick={() => { setActive(s); setPicked([]); }}
              className={`panel p-4 text-left transition hover:border-accent ${active?.id === s.id ? "border-accent" : ""}`}>
              <div className="flex items-center gap-2"><TierPill tier={s.requires.tier} /> → <TierPill tier={s.reward.tier} /></div>
              <div className="mt-2 text-lg font-black">{s.name}</div>
              <div className="text-sm text-muted">{s.description}</div>
              <div className={`mt-2 text-xs font-bold ${have >= s.requires.count ? "text-good" : "text-muted"}`}>You have {have} {s.requires.tier} card{have === 1 ? "" : "s"}</div>
            </button>
          );
        })}
      </div>

      {active && (
        <div className="panel space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-lg font-black">{active.name}</div>
            <div className="text-sm text-muted">Selected {picked.length}/{active.requires.count}</div>
            <button className="btn-ghost ml-auto" onClick={autoPick}>Pick lowest-value non-starters</button>
            <button className="btn-good" disabled={busy || picked.length !== active.requires.count} onClick={submit}>Complete set</button>
          </div>
          {eligible.length === 0 && <div className="text-muted">You don&apos;t have any {active.requires.tier} cards.</div>}
          <div className="flex flex-wrap gap-3">
            {eligible.map((o) => (
              <PlayerCard key={o.id} card={o.card} size="sm" selected={picked.includes(o.id)} onClick={() => toggle(o.id)}
                badge={o.inLineup ? <span className="rounded bg-accent px-1 text-[9px] font-bold text-white">STARTER</span> : undefined} />
            ))}
          </div>
        </div>
      )}
      {reward && <PackOpening cards={[reward]} title={`${active?.name ?? "Set"} reward`} color="#22c55e" onClose={() => { setReward(null); refresh(); }} />}
    </div>
  );
}
