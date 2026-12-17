import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { appUrl, createSession, upsertGoogleUser } from "@/lib/server/auth";

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete("oauth_state");
  if (!code || !state || !expected || state !== expected) return Response.redirect(`${appUrl()}/?error=login_failed`);

  // Exchange the code directly with Google over TLS; the ID token in the response is trusted as-is.
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl()}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return Response.redirect(`${appUrl()}/?error=login_failed`);
  const tokens = (await tokenRes.json()) as { id_token?: string };
  if (!tokens.id_token) return Response.redirect(`${appUrl()}/?error=login_failed`);
  const payload = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString()) as {
    sub: string; email?: string; email_verified?: boolean; name?: string; aud: string; iss: string;
  };
  if (payload.aud !== process.env.GOOGLE_CLIENT_ID || !payload.iss.includes("accounts.google.com") || !payload.email || !payload.email_verified) {
    return Response.redirect(`${appUrl()}/?error=login_failed`);
  }
  const user = await upsertGoogleUser(payload.sub, payload.email.toLowerCase(), payload.name);
  await createSession(user.id);
  return Response.redirect(`${appUrl()}/${user.onboarded ? "home" : "onboarding"}`);
}
