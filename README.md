# Gridiron Dynasty

A football card-collecting game: open packs, build a 53-man roster, simulate seasons against 31 CPU franchises, and play friends head to head. Web first (Next.js); the API is plain JSON so a mobile app can reuse it later.

All players and teams are fictional. Team identities are loose parodies (e.g. Dallas *Bullboys*, New York *Colossus*, Philadelphia *Seagulls*) and no real player names, logos or marks are used.

## Run it locally

```bash
npm install
npm run db:push        # creates prisma/dev.db (SQLite)
npm run dev            # http://localhost:3000
```

`.env` (copy from `.env.example`) has `DEV_LOGIN="1"`, which shows a **local test login** on the landing page so you can play without setting up Google. It is ignored in production builds.

## Google sign-in

1. Go to Google Cloud Console → APIs & Services → Credentials → **Create OAuth client ID** (type: Web application).
2. Authorized redirect URI: `http://localhost:3000/api/auth/google/callback` (add your production URL too, e.g. `https://yourgame.com/api/auth/google/callback`).
3. Put the client ID and secret in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and set `APP_URL` to the site's base URL.

No passwords are stored. Sessions are random tokens in an httpOnly cookie, hashed in the database.

## Where things live

| Path | What |
| --- | --- |
| `src/lib/game/` | Pure game logic, no database: catalog, values, packs, sets, challenges, lineup/chemistry, schedule, sim engine |
| `src/lib/game/config.ts` | **Economy tuning**: tiers, value bands, sell/buy rates, rewards, difficulty, chemistry |
| `src/lib/game/packs.ts` | **Pack definitions and odds** (shown to players exactly as written) |
| `src/lib/game/sim/engine.ts` | Play-by-play simulator; `SIM_TUNING` controls how much ratings matter |
| `src/lib/server/` | Database access, auth, coins ledger, season engine |
| `src/app/api/` | JSON API routes |
| `src/app/(game)/` | Game screens |
| `scripts/` | Balance tools (below) |

## Balance tools

```bash
npm run economy:packs     # expected value of every pack vs its price (keep quick-sell below 100%)
npm run economy:catalog   # card counts and value spread per tier
npm run sim:calibrate     # league-average box score + upset rate by rating gap
npm run sim:tune          # compare SIM_TUNING settings
npm run test:schedule     # validates generated schedules
```

## Production notes

- Switch `prisma/schema.prisma` to `provider = "postgresql"` and point `DATABASE_URL` at Postgres. SQLite is fine for a handful of friends but serializes writes.
- Set `APP_URL`, the Google credentials, and leave `DEV_LOGIN` unset.

See `DESIGN.md` for the game design and the decisions behind it.
