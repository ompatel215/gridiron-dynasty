"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Coins } from "@/components/Coins";
import { MeProvider, useMe } from "@/components/MeProvider";
import { api } from "@/lib/client/api";

const LINKS = [
  { href: "/home", label: "Home" },
  { href: "/season", label: "Season" },
  { href: "/team", label: "My Team" },
  { href: "/packs", label: "Store" },
  { href: "/collection", label: "Collection" },
  { href: "/market", label: "Market" },
  { href: "/sets", label: "Sets" },
  { href: "/challenges", label: "Challenges" },
  { href: "/h2h", label: "Head-to-Head" },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { me, loading, refresh } = useMe();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/");
    else if (!me.onboarded) router.replace("/onboarding");
  }, [me, loading, router]);
  if (!me?.onboarded) return <div className="flex flex-1 items-center justify-center text-muted">Loading…</div>;
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/home" className="font-black tracking-tight">GRIDIRON <span className="text-gold">DYNASTY</span></Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition ${path.startsWith(l.href) ? "bg-panel2 text-white" : "text-muted hover:text-white"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-line bg-panel px-3 py-1.5"><Coins value={me.coins} /></div>
            <button className="text-xs text-muted hover:text-white" onClick={async () => { await api("/api/auth/logout", { body: {} }); await refresh(); }}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <MeProvider>
      <Shell>{children}</Shell>
    </MeProvider>
  );
}
