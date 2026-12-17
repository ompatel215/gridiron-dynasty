"use client";
import { ATTR_NAMES, OVR_WEIGHTS, POSITION_NAMES, type Attr } from "@/lib/game/positions";
import { FRANCHISE_BY_ID } from "@/lib/game/franchises";
import { PROGRAM_LABEL, QUICK_SELL_RATE, TIER_LABEL } from "@/lib/game/config";
import type { Card, OwnedView } from "@/lib/client/types";
import { Coins } from "./Coins";
import { Modal } from "./Modal";
import { PlayerCard } from "./PlayerCard";

const GROUPS: { label: string; attrs: Attr[] }[] = [
  { label: "Physical", attrs: ["SPD", "ACC", "AGI", "STR", "STA", "TGH", "AWR"] },
  { label: "Offense", attrs: ["THP", "THA", "CAR", "BTK", "CTH", "RTE", "RBK", "PBK"] },
  { label: "Defense", attrs: ["TAK", "PRS", "BSH", "MCV", "ZCV"] },
  { label: "Kicking", attrs: ["KPW", "KAC"] },
];

const STAT_LABELS: [string, string][] = [
  ["games", "Games"], ["passCmp", "Completions"], ["passAtt", "Pass att."], ["passYds", "Pass yds"], ["passTd", "Pass TD"], ["passInt", "INT thrown"],
  ["rushAtt", "Carries"], ["rushYds", "Rush yds"], ["rushTd", "Rush TD"], ["rec", "Receptions"], ["recYds", "Rec yds"], ["recTd", "Rec TD"],
  ["tkl", "Tackles"], ["sck", "Sacks"], ["defInt", "Interceptions"], ["pd", "Pass defl."], ["ff", "Forced fumbles"],
  ["fgm", "FG made"], ["fga", "FG att."], ["fgLong", "Long FG"], ["xpm", "XP made"], ["punts", "Punts"], ["puntYds", "Punt yds"],
];

function barColor(v: number) {
  return v >= 90 ? "bg-emerald-400" : v >= 80 ? "bg-lime-400" : v >= 70 ? "bg-yellow-400" : v >= 60 ? "bg-orange-400" : "bg-red-500";
}

export function CardModal({
  card, owned, onClose, actions,
}: {
  card: Card;
  owned?: OwnedView;
  onClose: () => void;
  actions?: React.ReactNode;
}) {
  const f = FRANCHISE_BY_ID[card.franchiseId];
  const key = new Set(Object.keys(OVR_WEIGHTS[card.pos]));
  const stats = owned?.stats ?? {};
  const statRows = STAT_LABELS.filter(([k]) => stats[k]);
  return (
    <Modal onClose={onClose} wide>
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="flex flex-col items-center gap-3">
          <PlayerCard card={card} size="lg" />
          <div className="text-center text-sm text-muted">
            {POSITION_NAMES[card.pos]} · {f.city} {f.name}
            <br />
            {TIER_LABEL[card.tier]} · {PROGRAM_LABEL[card.program]} · {card.archetype}
          </div>
          <div className="w-full rounded-lg bg-panel2 p-3 text-sm">
            <div className="flex justify-between"><span className="text-muted">Value</span><Coins value={card.value} /></div>
            <div className="flex justify-between"><span className="text-muted">Quick sell (90%)</span><Coins value={Math.floor(card.value * QUICK_SELL_RATE)} /></div>
          </div>
          {owned && owned.injuryWeeks > 0 && (
            <div className="w-full rounded-lg bg-bad/20 p-2 text-center text-sm text-red-300">
              Injured: {owned.injuryNote} ({owned.injuryWeeks} wk)
            </div>
          )}
          {actions}
        </div>
        <div className="flex-1 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {GROUPS.map((g) => (
              <div key={g.label}>
                <div className="mb-1 text-xs font-bold uppercase text-muted">{g.label}</div>
                {g.attrs.map((a) => (
                  <div key={a} className={`flex items-center gap-2 text-xs ${key.has(a) ? "font-bold" : "text-muted"}`}>
                    <span className="w-28 truncate">{ATTR_NAMES[a]}</span>
                    <div className="h-1.5 flex-1 rounded bg-black/40">
                      <div className={`h-full rounded ${barColor(card.attrs[a])}`} style={{ width: `${card.attrs[a]}%` }} />
                    </div>
                    <span className="w-6 text-right tabular-nums">{card.attrs[a]}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">Bold attributes drive this position&apos;s overall rating and value.</p>
          {owned && (
            <div>
              <div className="mb-1 text-xs font-bold uppercase text-muted">Stats with your team</div>
              {statRows.length ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {statRows.map(([k, label]) => (
                    <div key={k} className="rounded bg-panel2 px-2 py-1">
                      <div className="text-[10px] uppercase text-muted">{label}</div>
                      <div className="font-bold tabular-nums">{stats[k]}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-muted">No games played yet.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
