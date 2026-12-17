"use client";
import { useEffect, useState } from "react";
import { CardFilters, EMPTY_FILTERS, type Filters } from "@/components/CardFilters";
import { CardModal } from "@/components/CardModal";
import { Coins } from "@/components/Coins";
import { useMe } from "@/components/MeProvider";
import { PlayerCard } from "@/components/PlayerCard";
import { api } from "@/lib/client/api";
import type { Card } from "@/lib/client/types";

interface Listing { card: Card; price: number }

export default function Market() {
  const { me, setCoins, toast } = useMe();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [affordable, setAffordable] = useState(false);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; pages: number; cards: Listing[] } | null>(null);
  const [detail, setDetail] = useState<Listing | null>(null);

  useEffect(() => {
    const p = new URLSearchParams({ ...filters, page: String(page) });
    if (affordable && me) p.set("maxPrice", String(me.coins));
    const t = setTimeout(() => api<typeof data>(`/api/market?${p}`).then(setData), 150);
    return () => clearTimeout(t);
  }, [filters, page, affordable, me]);

  const buy = async (l: Listing) => {
    try {
      const d = await api<{ coins: number }>("/api/market/buy", { body: { cardId: l.card.id } });
      setCoins(d.coins);
      toast(`Signed ${l.card.name}!`, "good");
      setDetail(null);
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-black">Player Market</h1>
        <p className="text-muted">Sign any player at full card value. Every card in the game is listed{data ? ` (${data.total.toLocaleString()} match)` : ""}.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <CardFilters value={filters} onChange={(f) => { setFilters(f); setPage(0); }} sorts={[["ovr", "Highest OVR"], ["price", "Highest price"], ["priceAsc", "Lowest price"]]} />
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={affordable} onChange={(e) => { setAffordable(e.target.checked); setPage(0); }} /> Only what I can afford
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        {data?.cards.map((l) => (
          <div key={l.card.id} className="flex flex-col items-center gap-1">
            <PlayerCard card={l.card} onClick={() => setDetail(l)} />
            <Coins value={l.price} className="text-sm" />
          </div>
        ))}
      </div>
      {data && data.pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-sm text-muted">Page {page + 1} of {data.pages}</span>
          <button className="btn-ghost" disabled={page >= data.pages - 1} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {detail && (
        <CardModal card={detail.card} onClose={() => setDetail(null)}
          actions={<button className="btn-good w-full" disabled={!me || me.coins < detail.price} onClick={() => buy(detail)}>Buy for <Coins value={detail.price} /></button>} />
      )}
    </div>
  );
}
