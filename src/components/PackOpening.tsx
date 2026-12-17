"use client";
import { useEffect, useMemo, useState } from "react";
import type { OwnedView } from "@/lib/client/types";
import { TIER_LABEL } from "@/lib/game/config";
import { Coins } from "./Coins";
import { PlayerCard } from "./PlayerCard";

const GLOW: Record<string, string> = {
  bronze: "#b07a43aa", silver: "#c8d0daaa", gold: "#f2cf5bcc", elite: "#9b6bffdd", legend: "#3ee8ccff",
};

export function useAnimationsPref() {
  const [on, setOn] = useState(() => typeof window === "undefined" || localStorage.getItem("gd_anim") !== "off");
  const set = (v: boolean) => {
    setOn(v);
    localStorage.setItem("gd_anim", v ? "on" : "off");
  };
  return [on, set] as const;
}

/**
 * Pack reveal: the pack shakes, then the best cards flip in one at a time
 * (worst to best), then everything is shown together. "Skip" jumps to the end.
 */
export function PackOpening({ cards, title, color, onClose }: { cards: OwnedView[]; title: string; color: string; onClose: () => void }) {
  const [animate, setAnimate] = useAnimationsPref();
  const sorted = useMemo(() => [...cards].sort((a, b) => a.card.value - b.card.value), [cards]);
  const spotlight = sorted.slice(-Math.min(5, sorted.length)); // ends with the best card
  const [rawPhase, setPhase] = useState<"pack" | "reveal" | "all">("pack");
  const phase = animate ? rawPhase : "all";
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (phase === "pack") {
      const t = setTimeout(() => setPhase("reveal"), 1700);
      return () => clearTimeout(t);
    }
    if (phase === "reveal") {
      const isLast = idx >= spotlight.length - 1;
      const t = setTimeout(() => (isLast ? setPhase("all") : setIdx((i) => i + 1)), isLast ? 2600 : 1300);
      return () => clearTimeout(t);
    }
  }, [phase, idx, spotlight.length]);

  const total = cards.reduce((s, c) => s + c.card.value, 0);
  const current = spotlight[idx];

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4">
      <div className="absolute top-4 right-4 flex items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={animate} onChange={(e) => setAnimate(e.target.checked)} /> Animations
        </label>
        {phase !== "all" && (
          <button className="btn-primary" onClick={() => setPhase("all")}>Skip animation &amp; reveal all</button>
        )}
      </div>

      {phase === "pack" && (
        <div className="flex flex-col items-center gap-6">
          <div className="pack-shake flex h-80 w-56 flex-col items-center justify-center rounded-2xl border-4 border-white/30 text-center shadow-2xl"
            style={{ background: `linear-gradient(160deg, ${color}, #000 140%)` }}>
            <div className="text-xs font-bold uppercase tracking-widest opacity-80">Gridiron Dynasty</div>
            <div className="mt-2 px-3 text-2xl font-black">{title}</div>
            <div className="mt-2 text-sm opacity-80">{cards.length} cards</div>
          </div>
          <div className="animate-pulse text-muted">Opening…</div>
        </div>
      )}

      {phase === "reveal" && current && (
        <div key={current.id} className="flex flex-col items-center gap-4">
          <div className="text-sm font-bold uppercase tracking-widest text-muted">
            {idx === spotlight.length - 1 ? "Best pull" : `Card ${idx + 1} of ${spotlight.length}`}
          </div>
          <div className="card-in glow rounded-xl" style={{ ["--glow" as string]: GLOW[current.card.tier] }}>
            <PlayerCard card={current.card} size="lg" />
          </div>
          <div className="text-2xl font-black">{TIER_LABEL[current.card.tier]} · {current.card.ovr} OVR</div>
        </div>
      )}

      {phase === "all" && (
        <div className="flex max-h-full w-full max-w-6xl flex-col items-center gap-4 overflow-y-auto py-10">
          <div className="text-2xl font-black">{title}</div>
          <div className="text-sm text-muted">Total value <Coins value={total} /></div>
          <div className="flex flex-wrap justify-center gap-3">
            {[...sorted].reverse().map((c, i) => (
              <div key={c.id} className="card-in" style={{ animationDelay: `${Math.min(i, 20) * 40}ms` }}>
                <PlayerCard card={c.card} size={cards.length > 12 ? "sm" : "md"} />
              </div>
            ))}
          </div>
          <button className="btn-primary mt-4 px-10" onClick={onClose}>Continue</button>
        </div>
      )}
    </div>
  );
}
