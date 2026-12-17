import { PACKS, expectedValue } from "../src/lib/game/packs";
import { QUICK_SELL_RATE } from "../src/lib/game/config";
for (const p of PACKS) {
  const ev = expectedValue(p);
  console.log(`${p.name.padEnd(18)} price ${String(p.price).padStart(7)}  EV ${String(ev).padStart(7)}  quick-sell ${Math.round(ev * QUICK_SELL_RATE / p.price * 100)}% of price`);
}
