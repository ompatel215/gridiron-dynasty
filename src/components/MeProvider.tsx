"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import type { Me } from "@/lib/client/types";

interface Ctx {
  me: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setCoins: (c: number) => void;
  toast: (msg: string, kind?: "good" | "bad" | "info") => void;
}
const MeCtx = createContext<Ctx>(null as unknown as Ctx);
export const useMe = () => useContext(MeCtx);

export function MeProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);

  const refresh = useCallback(async () => {
    const d = await api<{ user: Me | null }>("/api/me");
    setMe(d.user);
    setLoading(false);
  }, []);
  useEffect(() => {
    let alive = true;
    api<{ user: Me | null }>("/api/me").then((d) => {
      if (!alive) return;
      setMe(d.user);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toast = useCallback((msg: string, kind: "good" | "bad" | "info" = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  const setCoins = useCallback((coins: number) => setMe((m) => (m ? { ...m, coins } : m)), []);

  return (
    <MeCtx.Provider value={{ me, loading, refresh, setCoins, toast }}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`fade-up pointer-events-auto rounded-lg px-4 py-3 text-sm font-semibold shadow-xl ${t.kind === "bad" ? "bg-bad text-white" : t.kind === "good" ? "bg-good text-black" : "bg-panel2 border border-line"}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </MeCtx.Provider>
  );
}
