"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CardModal } from "@/components/CardModal";
import { useMe } from "@/components/MeProvider";
import { Modal } from "@/components/Modal";
import { PlayerCard } from "@/components/PlayerCard";
import { api } from "@/lib/client/api";
import type { OwnedView } from "@/lib/client/types";
import { FRANCHISE_BY_ID } from "@/lib/game/franchises";
import { CHEMISTRY_TIERS } from "@/lib/game/config";
import { DEFENSE_SLOTS, OFFENSE_SLOTS, POSITIONS, SLOT_POSITIONS, ST_SLOTS, type Slot } from "@/lib/game/positions";

interface TeamData {
  lineup: Partial<Record<Slot, string>>;
  rosterMax: number;
  cards: OwnedView[];
  effective: Record<Slot, { key: string; name: string; ovr: number; replacement: boolean }>;
  ratings: { overall: number; offense: number; defense: number; special: number };
  chemistry: { franchiseId: string; count: number; boost: number }[];
}

const SLOT_LABEL: Partial<Record<Slot, string>> = { DT1: "DT", DT2: "DT", LOLB: "LOLB", ROLB: "ROLB" };

export default function Team() {
  const { me, toast, refresh } = useMe();
  const [data, setData] = useState<TeamData | null>(null);
  const [picking, setPicking] = useState<Slot | null>(null);
  const [detail, setDetail] = useState<OwnedView | null>(null);
  const [rosterPos, setRosterPos] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => api<TeamData>("/api/team").then(setData), []);
  useEffect(() => {
    load();
    if (me && me.tutorialStep < 1) api("/api/me", { method: "PATCH", body: { tutorialStep: 1 } }).then(refresh);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map((data?.cards ?? []).map((c) => [c.id, c])), [data]);
  const roster = useMemo(() => (data?.cards ?? []).filter((c) => c.onRoster), [data]);

  const save = async (lineup: TeamData["lineup"], rosterIds: string[]) => {
    setSaving(true);
    try {
      await api("/api/team", { method: "PUT", body: { lineup, roster: rosterIds } });
      await load();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setSaving(false);
    }
  };

  if (!data) return <div className="text-muted">Loading…</div>;
  if (!data.cards.length) return <div className="panel p-6">You don&apos;t have any players yet. Open your starter pack from the Home page.</div>;

  const rosterIds = roster.map((c) => c.id);
  const playerIdOnRoster = new Set(roster.map((c) => c.card.playerId));

  const assign = (slot: Slot, o: OwnedView) => {
    const lineup = { ...data.lineup };
    for (const [s, id] of Object.entries(lineup)) if (id === o.id) delete lineup[s as Slot];
    lineup[slot] = o.id;
    let ids = rosterIds;
    if (!o.onRoster) {
      // Swap out another version of the same player if one is on the roster.
      const sameplayer = roster.find((c) => c.card.playerId === o.card.playerId);
      if (sameplayer) {
        ids = ids.filter((x) => x !== sameplayer.id);
        for (const [s, id] of Object.entries(lineup)) if (id === sameplayer.id) delete lineup[s as Slot];
      } else if (ids.length >= data.rosterMax) {
        toast(`Your roster is full (${data.rosterMax}). Remove someone first.`, "bad");
        return;
      }
      ids = [...ids, o.id];
    }
    setPicking(null);
    save(lineup, ids);
  };

  const removeFromRoster = (o: OwnedView) => {
    const lineup = { ...data.lineup };
    for (const [s, id] of Object.entries(lineup)) if (id === o.id) delete lineup[s as Slot];
    save(lineup, rosterIds.filter((x) => x !== o.id));
  };
  const addToRoster = (o: OwnedView) => {
    if (rosterIds.length >= data.rosterMax) return toast("Roster is full", "bad");
    if (playerIdOnRoster.has(o.card.playerId)) return toast("Another version of this player is already on your roster", "bad");
    save(data.lineup, [...rosterIds, o.id]);
  };
  const autoBuild = async () => {
    setSaving(true);
    try {
      await api("/api/team/auto", { body: {} });
      await load();
      toast("Best roster and lineup set", "good");
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setSaving(false);
    }
  };

  const slotCard = (slot: Slot) => {
    const id = data.lineup[slot];
    const o = id ? byId.get(id) : undefined;
    const eff = data.effective[slot];
    const replaced = o && eff && eff.key !== o.id;
    return (
      <div key={slot} className="flex flex-col items-center gap-1">
        <div className="text-[10px] font-bold uppercase text-muted">{SLOT_LABEL[slot] ?? slot}</div>
        {o ? (
          <PlayerCard card={o.card} size="sm" onClick={() => setPicking(slot)}
            badge={o.injuryWeeks > 0 ? <span className="rounded bg-bad px-1 text-[9px] font-bold text-white">INJ</span> : undefined} />
        ) : (
          <button onClick={() => setPicking(slot)} className="flex h-40 w-28 flex-col items-center justify-center rounded-xl border-2 border-dashed border-line text-xs text-muted hover:border-accent">
            <span className="text-2xl">+</span>Empty
            {eff && <span className="mt-1 px-1 text-center text-[10px]">Fill-in: {eff.name} ({eff.ovr})</span>}
          </button>
        )}
        {replaced && <div className="max-w-28 truncate text-[10px] text-yellow-400">Playing: {eff.name}</div>}
      </div>
    );
  };

  const eligible = picking
    ? data.cards
        .filter((c) => SLOT_POSITIONS[picking].includes(c.card.pos))
        .sort((a, b) => b.card.ovr - a.card.ovr)
    : [];

  const nextChem = (count: number) => CHEMISTRY_TIERS.find((t) => t.count > count);
  const benchCards = data.cards.filter((c) => !c.onRoster && (!rosterPos || c.card.pos === rosterPos)).sort((a, b) => b.card.ovr - a.card.ovr);
  const rosterShown = roster.filter((c) => !rosterPos || c.card.pos === rosterPos).sort((a, b) => POSITIONS.indexOf(a.card.pos) - POSITIONS.indexOf(b.card.pos) || b.card.ovr - a.card.ovr);
  const inLineup = new Set(Object.values(data.lineup));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">My Team</h1>
          <p className="text-muted">Injured or empty slots are filled automatically by your best healthy backup on game day.</p>
        </div>
        <div className="flex items-center gap-3">
          {(["overall", "offense", "defense", "special"] as const).map((k) => (
            <div key={k} className="panel px-3 py-1.5 text-center">
              <div className="text-xl font-black tabular-nums">{data.ratings[k]}</div>
              <div className="text-[10px] font-bold uppercase text-muted">{k === "special" ? "ST" : k}</div>
            </div>
          ))}
          <button className="btn-primary" disabled={saving} onClick={autoBuild}>Auto-build best team</button>
        </div>
      </div>

      <div className="panel p-4">
        <div className="mb-2 text-sm font-bold">Team chemistry</div>
        <p className="mb-2 text-xs text-muted">
          Starters from the same franchise boost each other: {CHEMISTRY_TIERS.map((t) => `${t.count}+ players = +${t.boost}`).join(", ")} to every attribute.
        </p>
        <div className="flex flex-wrap gap-2">
          {data.chemistry.length === 0 && <span className="text-sm text-muted">No chemistry bonuses yet.</span>}
          {data.chemistry.map((c) => {
            const f = FRANCHISE_BY_ID[c.franchiseId];
            const n = nextChem(c.count);
            return (
              <span key={c.franchiseId} className="chip flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: f.primary }} />
                {f.name} ×{c.count} <span className="text-good">+{c.boost}</span>
                {n && <span className="text-muted">({n.count - c.count} more for +{n.boost})</span>}
              </span>
            );
          })}
        </div>
      </div>

      {[
        { title: "Offense", slots: OFFENSE_SLOTS, rating: data.ratings.offense },
        { title: "Defense", slots: DEFENSE_SLOTS, rating: data.ratings.defense },
        { title: "Special Teams", slots: ST_SLOTS, rating: data.ratings.special },
      ].map((u) => (
        <div key={u.title} className="panel p-4">
          <div className="mb-3 flex items-baseline gap-2">
            <div className="text-lg font-black">{u.title}</div>
            <div className="text-sm text-muted">{u.rating} OVR</div>
          </div>
          <div className="flex flex-wrap gap-3">{u.slots.map(slotCard)}</div>
        </div>
      ))}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-lg font-black">Roster <span className="text-sm text-muted">{roster.length}/{data.rosterMax}</span></div>
            <select className="input" value={rosterPos} onChange={(e) => setRosterPos(e.target.value)}>
              <option value="">All positions</option>
              {POSITIONS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div className="max-h-[480px] divide-y divide-line overflow-y-auto">
            {rosterShown.map((o) => (
              <div key={o.id} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="w-9 font-bold text-muted">{o.card.pos}</span>
                <span className={`tier-${o.card.tier} w-8 rounded text-center font-black text-black`}>{o.card.ovr}</span>
                <button className="flex-1 truncate text-left hover:underline" onClick={() => setDetail(o)}>{o.card.name}</button>
                {o.injuryWeeks > 0 && <span className="text-xs text-bad">INJ {o.injuryWeeks}w</span>}
                {inLineup.has(o.id) ? <span className="text-xs text-accent">Starter</span> : (
                  <button className="text-xs text-muted hover:text-bad" disabled={saving} onClick={() => removeFromRoster(o)}>Remove</button>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-4">
          <div className="mb-3 text-lg font-black">Not on roster <span className="text-sm text-muted">{benchCards.length}</span></div>
          <div className="max-h-[480px] divide-y divide-line overflow-y-auto">
            {benchCards.length === 0 && <div className="text-sm text-muted">Every card you own is on the roster.</div>}
            {benchCards.map((o) => (
              <div key={o.id} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="w-9 font-bold text-muted">{o.card.pos}</span>
                <span className={`tier-${o.card.tier} w-8 rounded text-center font-black text-black`}>{o.card.ovr}</span>
                <button className="flex-1 truncate text-left hover:underline" onClick={() => setDetail(o)}>{o.card.name}</button>
                <button className="text-xs text-accent hover:underline" disabled={saving} onClick={() => addToRoster(o)}>Add</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {picking && (
        <Modal onClose={() => setPicking(null)} wide>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-black">Choose a {SLOT_POSITIONS[picking].join(" / ")} for {SLOT_LABEL[picking] ?? picking}</h2>
            {data.lineup[picking] && (
              <button className="btn-ghost" onClick={() => {
                const l = { ...data.lineup };
                delete l[picking];
                setPicking(null);
                save(l, rosterIds);
              }}>Clear slot</button>
            )}
          </div>
          {eligible.length === 0 && <div className="text-muted">You don&apos;t own anyone who can play here yet. Try the Market or a pack.</div>}
          <div className="flex flex-wrap gap-3">
            {eligible.map((o) => (
              <PlayerCard key={o.id} card={o.card} size="sm" selected={data.lineup[picking] === o.id} onClick={() => assign(picking, o)}
                badge={
                  <div className="flex flex-col items-end gap-0.5">
                    {inLineup.has(o.id) && <span className="rounded bg-accent px-1 text-[9px] font-bold text-white">STARTER</span>}
                    {!o.onRoster && <span className="rounded bg-black/70 px-1 text-[9px] font-bold text-white">NOT ON ROSTER</span>}
                    {o.injuryWeeks > 0 && <span className="rounded bg-bad px-1 text-[9px] font-bold text-white">INJ</span>}
                  </div>
                } />
            ))}
          </div>
        </Modal>
      )}
      {detail && <CardModal card={detail.card} owned={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
