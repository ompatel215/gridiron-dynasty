"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { CONFERENCE_NAMES, FRANCHISES } from "@/lib/game/franchises";

export default function Onboarding() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [teamName, setTeamName] = useState("");
  const [franchiseId, setFranchiseId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ user: { onboarded: boolean } | null }>("/api/me").then((d) => {
      if (!d.user) router.replace("/");
      else if (d.user.onboarded) router.replace("/home");
    });
  }, [router]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/onboarding", { body: { username, teamName, franchiseId } });
      router.push("/home");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-black">Create your team</h1>
        <p className="text-muted">Pick a username your friends can find you by, name your team, and choose the league slot you&apos;ll play in. Your slot decides your division and rivals.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <div className="text-xs font-bold uppercase text-muted">Username</div>
          <input className="input w-full" value={username} maxLength={20} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. blitzking" />
        </label>
        <label className="space-y-1">
          <div className="text-xs font-bold uppercase text-muted">Team name</div>
          <input className="input w-full" value={teamName} maxLength={30} onChange={(e) => setTeamName(e.target.value)} placeholder="e.g. Austin Armadillos" />
        </label>
      </div>
      <div className="space-y-4">
        <div className="text-xs font-bold uppercase text-muted">League slot</div>
        {(["AC", "NC"] as const).map((conf) => (
          <div key={conf}>
            <div className="mb-2 font-bold">{CONFERENCE_NAMES[conf]}</div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {(["East", "North", "South", "West"] as const).map((div) => (
                <div key={div} className="panel p-3">
                  <div className="mb-2 text-xs font-bold uppercase text-muted">{conf} {div}</div>
                  <div className="space-y-1">
                    {FRANCHISES.filter((f) => f.conference === conf && f.division === div).map((f) => (
                      <button key={f.id} onClick={() => setFranchiseId(f.id)}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition ${franchiseId === f.id ? "bg-accent text-white" : "hover:bg-panel2"}`}>
                        <span className="h-3 w-3 rounded-full" style={{ background: f.primary, boxShadow: `0 0 0 2px ${f.secondary}` }} />
                        {f.city} {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {error && <div className="rounded bg-bad/20 p-3 text-sm text-red-300">{error}</div>}
      <button className="btn-primary w-full py-3 text-base" disabled={busy || !username || !teamName || !franchiseId} onClick={submit}>
        Start my dynasty
      </button>
    </main>
  );
}
