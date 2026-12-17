"use client";
import { useEffect, useMemo, useState } from "react";
import { CardFilters, EMPTY_FILTERS, type Filters } from "@/components/CardFilters";
import { CardModal } from "@/components/CardModal";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { PlayerCard } from "@/components/PlayerCard";
import { api } from "@/lib/client/api";
import type { OwnedView } from "@/lib/client/types";
import { QUICK_SELL_RATE } from "@/lib/game/config";

export default function Collection() {
  const { setCoins, toast } = useMe();
  const [cards, setCards] = useState<OwnedView[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<OwnedView | null>(null);

  const load = () => api<{ cards: OwnedView[] }>("/api/collection").then((d) => setCards(d.cards));
  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => {
    const q = filters.q.toLowerCase();
    return cards
      .filter((o) => (!q || o.card.name.toLowerCase().includes(q)) && (!filters.pos || o.card.pos === filters.pos) && (!filters.tier || o.card.tier === filters.tier) && (!filters.team || o.card.franchiseId === filters.team))
      .sort((a, b) =>
        filters.sort === "value" ? b.card.value - a.card.value :
        filters.sort === "new" ? b.acquiredAt.localeCompare(a.acquiredAt) :
        b.card.ovr - a.card.ovr);
  }, [cards, filters]);

  const sellTotal = cards.filter((c) => selected.has(c.id)).reduce((s, c) => s + Math.floor(c.card.value * QUICK_SELL_RATE), 0);

  const sell = async (ids: string[]) => {
    const starters = cards.filter((c) => ids.includes(c.id) && c.inLineup).length;
    if (starters && !confirm(`${starters} of these card${starters > 1 ? "s are" : " is"} in your starting lineup. Sell anyway?`)) return;
    try {
      const d = await api<{ coins: number }>("/api/collection/sell", { body: { ids } });
      setCoins(d.coins);
      toast(`Sold ${ids.length} card${ids.length > 1 ? "s" : ""}`, "good");
      setSelected(new Set());
      setDetail(null);
      load();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Collection</h1>
          <p className="text-muted">{cards.length} cards · quick sell pays {Math.round(QUICK_SELL_RATE * 100)}% of value</p>
        </div>
        <div className="flex items-center gap-2">
          {selectMode && selected.size > 0 && (
            <button className="btn-danger" onClick={() => sell([...selected])}>Sell {selected.size} for <Coins value={sellTotal} /></button>
          )}
          <button className="btn-ghost" onClick={() => { setSelectMode(!selectMode); setSelected(new Set()); }}>
            {selectMode ? "Cancel" : "Select to sell"}
          </button>
        </div>
      </div>
      <CardFilters value={filters} onChange={setFilters} sorts={[["ovr", "Highest OVR"], ["value", "Highest value"], ["new", "Newest"]]} />
      <div className="flex flex-wrap gap-3">
        {shown.map((o) => (
          <PlayerCard key={o.id} card={o.card} selected={selected.has(o.id)}
            onClick={() => (selectMode ? toggle(o.id) : setDetail(o))}
            badge={
              <div className="flex flex-col items-end gap-0.5">
                {o.inLineup && <span className="rounded bg-accent px-1 text-[9px] font-bold text-white">STARTER</span>}
                {!o.inLineup && o.onRoster && <span className="rounded bg-black/60 px-1 text-[9px] font-bold text-white">ROSTER</span>}
                {o.injuryWeeks > 0 && <span className="rounded bg-bad px-1 text-[9px] font-bold text-white">INJ {o.injuryWeeks}w</span>}
              </div>
            } />
        ))}
      </div>
      {detail && (
        <CardModal card={detail.card} owned={detail} onClose={() => setDetail(null)}
          actions={<button className="btn-danger w-full" onClick={() => sell([detail.id])}>Quick sell for <Coins value={Math.floor(detail.card.value * QUICK_SELL_RATE)} /></button>} />
      )}
    </div>
  );
}
