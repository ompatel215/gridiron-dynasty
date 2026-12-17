"use client";
import { useEffect, useState } from "react";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { Modal } from "@/components/Modal";
import { PackOpening } from "@/components/PackOpening";
import { TierPill } from "@/components/PlayerCard";
import { api } from "@/lib/client/api";
import type { OwnedView } from "@/lib/client/types";
import { TIERS } from "@/lib/game/config";
import type { PackDef } from "@/lib/game/packs";

type PackInfo = PackDef & { cardCount: number; atLeastOne: Record<string, number>; expectedValue: number };

export default function Store() {
  const { me, setCoins, toast, refresh } = useMe();
  const [packs, setPacks] = useState<PackInfo[]>([]);
  const [odds, setOdds] = useState<PackInfo | null>(null);
  const [opening, setOpening] = useState<{ pack: PackInfo; cards: OwnedView[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<{ packs: PackInfo[] }>("/api/packs").then((d) => setPacks(d.packs));
  }, []);

  const buy = async (p: PackInfo) => {
    setBusy(p.id);
    try {
      const d = await api<{ coins: number; cards: OwnedView[] }>("/api/packs/open", { body: { packId: p.id } });
      setCoins(d.coins);
      setOpening({ pack: p, cards: d.cards });
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black">Store</h1>
        <p className="text-muted">Every pack lists its exact odds. New cards join your roster automatically while it has room.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {packs.map((p) => (
          <div key={p.id} className="panel flex flex-col overflow-hidden">
            <div className="flex h-36 flex-col items-center justify-center text-center" style={{ background: `linear-gradient(160deg, ${p.color}, #000 160%)` }}>
              <div className="text-2xl font-black drop-shadow">{p.name}</div>
              <div className="text-sm opacity-90">{p.cardCount} cards{p.positions ? ` · ${p.id === "offense" ? "Offense" : "Defense"} only` : ""}</div>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <p className="text-sm text-muted">{p.description}</p>
              <div className="flex flex-wrap gap-1">
                {TIERS.filter((t) => p.atLeastOne[t]).map((t) => (
                  <span key={t} className="flex items-center gap-1 text-[11px] text-muted"><TierPill tier={t} /> {p.atLeastOne[t]}%</span>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between">
                <Coins value={p.price} className="text-lg" />
                <button className="text-xs text-accent hover:underline" onClick={() => setOdds(p)}>View odds</button>
              </div>
              <button className="btn-primary" disabled={!me || me.coins < p.price || busy !== null} onClick={() => buy(p)}>
                {busy === p.id ? "Opening…" : "Buy & open"}
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Percentages under each pack are the chance of getting at least one card of that tier.</p>

      {odds && (
        <Modal onClose={() => setOdds(null)}>
          <h2 className="text-xl font-black">{odds.name} odds</h2>
          <p className="mb-4 text-sm text-muted">Each card is drawn independently. Within a tier, every eligible player is equally likely.</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-muted">
                <th className="py-1">Cards</th>
                {TIERS.map((t) => <th key={t} className="py-1 text-right"><TierPill tier={t} /></th>)}
              </tr>
            </thead>
            <tbody>
              {odds.slots.map((s, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-2">{s.count}× {s.label ?? "card"}</td>
                  {TIERS.map((t) => <td key={t} className="py-2 text-right tabular-nums">{s.odds[t] ? `${s.odds[t]}%` : "–"}</td>)}
                </tr>
              ))}
              <tr className="border-t border-line font-bold">
                <td className="py-2">At least one</td>
                {TIERS.map((t) => <td key={t} className="py-2 text-right tabular-nums">{odds.atLeastOne[t] ? `${odds.atLeastOne[t]}%` : "–"}</td>)}
              </tr>
            </tbody>
          </table>
        </Modal>
      )}
      {opening && (
        <PackOpening cards={opening.cards} title={opening.pack.name} color={opening.pack.color} onClose={() => { setOpening(null); refresh(); }} />
      )}
    </div>
  );
}
