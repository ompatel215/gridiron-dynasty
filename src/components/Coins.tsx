import { fmt } from "@/lib/client/api";

export function Coins({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${className}`}>
      <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-yellow-600 bg-gold" />
      {fmt(value)}
    </span>
  );
}
