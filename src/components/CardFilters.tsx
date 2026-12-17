"use client";
import { TIERS } from "@/lib/game/config";
import { FRANCHISES } from "@/lib/game/franchises";
import { POSITIONS } from "@/lib/game/positions";

export interface Filters {
  q: string;
  pos: string;
  tier: string;
  team: string;
  sort: string;
}
export const EMPTY_FILTERS: Filters = { q: "", pos: "", tier: "", team: "", sort: "ovr" };

export function CardFilters({ value, onChange, sorts }: { value: Filters; onChange: (f: Filters) => void; sorts: [string, string][] }) {
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="flex flex-wrap gap-2">
      <input className="input w-48" placeholder="Search name" value={value.q} onChange={set("q")} />
      <select className="input" value={value.pos} onChange={set("pos")}>
        <option value="">All positions</option>
        {POSITIONS.map((p) => <option key={p}>{p}</option>)}
      </select>
      <select className="input" value={value.tier} onChange={set("tier")}>
        <option value="">All tiers</option>
        {TIERS.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
      </select>
      <select className="input" value={value.team} onChange={set("team")}>
        <option value="">All teams</option>
        {FRANCHISES.map((f) => <option key={f.id} value={f.id}>{f.city} {f.name}</option>)}
      </select>
      <select className="input" value={value.sort} onChange={set("sort")}>
        {sorts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </div>
  );
}
