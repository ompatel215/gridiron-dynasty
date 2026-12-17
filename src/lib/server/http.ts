import type { User } from "@prisma/client";
import { currentUser } from "./auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const bad = (msg: string) => new HttpError(400, msg);

export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

/** Wrap a route handler: resolves the signed-in user and turns errors into JSON. */
export function withUser<C>(
  handler: (user: User, req: Request, ctx: C) => Promise<Response>,
  opts: { requireOnboarded?: boolean } = { requireOnboarded: true },
) {
  return async (req: Request, ctx: C) => {
    try {
      const user = await currentUser();
      if (!user) return json({ error: "Not signed in" }, 401);
      if (opts.requireOnboarded !== false && !user.onboarded) return json({ error: "Finish setting up your team first" }, 403);
      return await handler(user, req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      // Lock timeout / transaction conflict: another request for this account is in progress.
      const code = (e as { code?: string }).code;
      if (code === "P1008" || code === "P2028" || code === "P2034") return json({ error: "Busy finishing your last action. Please try again." }, 409);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw bad("Invalid request body");
  }
}
