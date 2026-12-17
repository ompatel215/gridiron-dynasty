import { CONFERENCE_NAMES, FRANCHISES } from "@/lib/game/franchises";

export async function GET() {
  return Response.json({ franchises: FRANCHISES, conferences: CONFERENCE_NAMES });
}
