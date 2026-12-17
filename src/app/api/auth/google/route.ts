import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { appUrl, googleConfigured } from "@/lib/server/auth";

export async function GET() {
  if (!googleConfigured()) return Response.redirect(`${appUrl()}/?error=google_not_configured`);
  const state = randomBytes(16).toString("base64url");
  const jar = await cookies();
  jar.set("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${appUrl()}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
