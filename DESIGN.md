# Gridiron Dynasty: design notes

This records what the first version does and why, so tuning later has a reference point. Every number below is a starting value in `src/lib/game/config.ts` or `src/lib/game/packs.ts`.

## Players and cards

- ~2,200 cards, generated from a fixed seed (identical on every server, no database needed). 32 franchises × ~51 players, 10 practice-squad players per franchise, and 40 retired **Legends**.
- Each card has 22 attributes (speed, acceleration, throw accuracy, man coverage, …). **Overall (OVR)** is a position-weighted average of the attributes that matter for that position.
- **Tiers by OVR:** Bronze < 65, Silver 65–74, Gold 75–84, Elite 85–91, Legend 92+.
- **Programs:** the same player can have several cards. *Base*, *Rising Star* (boosted depth players), *Primetime* (boosted stars), *Legends*.
- Cards cannot be upgraded.

## Card value

Each tier has a coin band (Bronze 50–320, Silver 450–2,500, Gold 2,500–15,000, Elite 15,000–80,000, Legend 80,000–450,000). A card's place in its band comes from:

1. its OVR within the tier's range,
2. its **premium attributes** for its position (speed first for most positions), and
3. a penalty for any key attribute far below its OVR.

Outliers can leak up to 45% past a band edge (in log scale), so a great Gold card can price like a low Elite and a poor Gold like a mid Silver. Position multipliers make QBs dearer and kickers cheaper.

Quick sell pays 90% of value; the Market sells any card at 100%.

## Packs

Prices range from 2,000 (Bronze) to 200,000 (Legend). Odds are per card slot and shown in the store, including the "chance of at least one" per tier.

**Rule:** a pack's expected quick-sell value must stay below its price, or coins become infinite. With the first-draft value bands, a 2,000 Bronze pack was worth 3.7× its price at quick sell. The current setup returns 51–73% (`npm run economy:packs`).

Starter pack (free, once): one Bronze or Silver player for every lineup slot, 16 Bronze backups and one Gold.

## Team building

- **53-man roster** from your collection. Starting lineup slots: QB, RB, FB, WR×4, TE, LT, LG, C, RG, RT; LE, DT×2, RE, LOLB, MLB, ROLB, CB×3, FS, SS; K, P.
- The sim picks 11 per snap by formation (spread with 4 WR, base with TE, heavy with FB; nickel defense brings in CB3 against 3+ WR).
- Bench players matter: tired starters rotate out, and injured or empty slots are filled by the best healthy backup, or a 45-rated replacement player if there is none.
- **Chemistry:** 3 / 6 / 10 starters from the same franchise give +1 / +2 / +3 to all of those players' attributes.
- Only one version of a player can be on the roster.

## Simulation

Every snap is a matchup between the specific players on the field: line blocking vs pass rush, each receiver vs the defender covering him, the runner vs the run defense, the kicker's power and accuracy vs distance. A strong offense against a weak defense plays out differently from the reverse, even when the two teams' overall ratings are equal.

How much ratings matter (`SIM_TUNING`):
- Attributes are judged **relative to the two teams' average**, so only the gap between teams matters. Two weak teams play normal-looking football.
- Differences are compressed (`COMPRESS`), and each team gets a random game-day form swing (`FORM_SD`).
- When a game is lopsided in the second half, the leader plays conservatively and the trailer gets prevent-defense yardage, as in real games.

Current results (`npm run sim:calibrate`):

| Rating gap | Underdog wins |
| --- | --- |
| 0 | ~50% |
| 5 | ~32% |
| 10 | ~17% |
| 20 | ~5% |

League averages: ~23 points per team, ~62% completions, ~4.2 yards per carry, ~2.7 sacks.

Injuries happen on contact (about 0.5 per game across both teams). Toughness lowers the chance. They last 0–8 weeks, or rarely the whole season, and heal by one week per week played. They only apply in season games.

## Seasons

- You choose a league slot (franchise) at sign-up. It sets your division and rivals; your team replaces that CPU franchise in the league.
- NFL-style 17-game schedule over 18 weeks: 6 division games, 4 against a rotating in-conference division, 4 against a rotating other-conference division, 2 same-place games and a 17th inter-conference game, with one bye per team.
- Playoffs: 7 teams per conference (4 division winners and 3 wild cards; the #1 seed gets a bye), then the Championship Bowl.
- Difficulty shifts every CPU team's ratings: Rookie −14, Pro −6, All-Pro ±0, Legend +6. Coin rewards scale ×0.6 / ×1 / ×1.5 / ×2.2. A fresh starter team (~65 OVR) is about even on Rookie.
- Rewards: 400 per game, +1,100 per win, playoff wins 4,000, playoff berth 5,000, division title 3,000, championship 25,000 (all before the difficulty multiplier).
- Your games are fully simulated play by play and can be watched back at 1×, 3× or 10×, or skipped to the final. CPU-vs-CPU games use a fast score-only sim.

## Other modes and systems

- **Head-to-head:** your current team vs a friend's (found by username). No injuries; the friend's account is untouched. Coins for your first 5 games per day.
- **Sets:** 5 Bronze → random Silver, 5 Silver → random Gold, 8 Gold → random Elite, 6 Elite → random Legend. Repeatable.
- **Challenges:** daily, weekly and one-time milestones, claimed for coins.
- **Card stats:** every owned card records its career stats with your team (yards, TDs, tackles, sacks…), shown in its info panel.

## Not built yet (planned)

- Leaderboards and real multiplayer.
- Second currency and rewarded ads.
- Controlling plays yourself.
- Mobile app (the JSON API is ready for one).

## Open questions to tune by playing

- Is the season too grindy? One Pro season earns roughly 15–25k coins, about one Gold pack.
- Should the Market sell Legends at all, or should they be pack-only to keep packs exciting?
- Pack odds and value bands: tune once you see what friends actually pull.
