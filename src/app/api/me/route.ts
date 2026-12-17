import { currentUser, devLoginEnabled, googleConfigured } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { json } from "@/lib/server/http";
import { userTeamMeta } from "@/lib/server/team";

export async function GET() {
  const user = await currentUser();
  const auth = { google: googleConfigured(), dev: devLoginEnabled() };
  if (!user) return json({ user: null, auth });
  const [cardCount, gamesPlayed, packsOpened, seasons] = await Promise.all([
    db.ownedCard.count({ where: { userId: user.id } }),
    db.game.count({ where: { userId: user.id } }),
    db.packOpening.count({ where: { userId: user.id } }),
    db.season.count({ where: { userId: user.id } }),
  ]);
  return json({
    auth,
    user: {
      id: user.id, email: user.email, username: user.username, teamName: user.teamName, franchiseId: user.franchiseId,
      coins: user.coins, onboarded: user.onboarded, starterOpened: user.starterOpened, tutorialStep: user.tutorialStep,
      cardCount, gamesPlayed, packsOpened, hasSeason: seasons > 0, team: user.onboarded ? userTeamMeta(user) : null,
    },
  });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Not signed in" }, 401);
  const { tutorialStep } = (await req.json()) as { tutorialStep?: number };
  if (typeof tutorialStep === "number") await db.user.update({ where: { id: user.id }, data: { tutorialStep: Math.max(0, Math.min(99, tutorialStep)) } });
  return json({ ok: true });
}
