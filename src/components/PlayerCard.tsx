"use client";
import { FRANCHISE_BY_ID } from "@/lib/game/franchises";
import { PROGRAM_LABEL } from "@/lib/game/config";
import type { Card } from "@/lib/client/types";

const TEXT_DARK = new Set(["silver", "gold", "legend"]);

export function PlayerCard({
  card, size = "md", onClick, selected, badge, dim,
}: {
  card: Card;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  selected?: boolean;
  badge?: React.ReactNode;
  dim?: boolean;
}) {
  const f = FRANCHISE_BY_ID[card.franchiseId];
  const dims = size === "sm" ? "w-28 h-40 text-[10px]" : size === "lg" ? "w-56 h-80 text-sm" : "w-36 h-52 text-xs";
  const ovrSize = size === "sm" ? "text-2xl" : size === "lg" ? "text-5xl" : "text-3xl";
  const dark = TEXT_DARK.has(card.tier);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tier-${card.tier} relative ${dims} shrink-0 overflow-hidden rounded-xl p-[3px] text-left shadow-lg transition ${onClick ? "hover:-translate-y-1 hover:shadow-2xl cursor-pointer" : "cursor-default"} ${selected ? "ring-4 ring-accent" : ""} ${dim ? "opacity-40" : ""}`}
    >
      <div className={`flex h-full flex-col rounded-[10px] ${dark ? "bg-white/10 text-black" : "bg-black/20 text-white"} p-2`}>
        <div className="flex items-start justify-between">
          <div className="leading-none">
            <div className={`${ovrSize} font-black`}>{card.ovr}</div>
            <div className="font-bold opacity-80">{card.pos}</div>
          </div>
          <div className="text-right font-bold leading-tight">
            <div className="rounded px-1 text-white" style={{ background: f?.primary }}>{card.franchiseId}</div>
            {card.program !== "base" && <div className="mt-1 uppercase opacity-80">{PROGRAM_LABEL[card.program]}</div>}
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="flex aspect-square w-1/2 items-center justify-center rounded-full border-2 border-current/30 font-black opacity-70" style={{ fontSize: size === "lg" ? 40 : size === "sm" ? 18 : 24 }}>
            {card.jersey}
          </div>
        </div>
        <div className="leading-tight">
          <div className="truncate font-bold uppercase opacity-80">{card.name.split(" ")[0]}</div>
          <div className={`truncate font-black uppercase ${size === "lg" ? "text-xl" : "text-sm"}`}>{card.name.split(" ").slice(1).join(" ")}</div>
          <div className="truncate opacity-70">{card.archetype}</div>
        </div>
      </div>
      {badge && <div className="absolute right-1 bottom-1">{badge}</div>}
    </button>
  );
}

export function TierPill({ tier }: { tier: string }) {
  return <span className={`tier-${tier} rounded px-2 py-0.5 text-[10px] font-black uppercase text-black`}>{tier}</span>;
}
