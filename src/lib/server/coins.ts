import { bad } from "./http";
import type { Tx } from "./db";

/** Add (or with a negative amount, spend) coins atomically, and record it in the ledger. */
export async function changeCoins(tx: Tx, userId: string, amount: number, reason: string) {
  if (amount < 0) {
    const res = await tx.user.updateMany({ where: { id: userId, coins: { gte: -amount } }, data: { coins: { increment: amount } } });
    if (res.count === 0) throw bad("Not enough coins");
  } else if (amount > 0) {
    await tx.user.update({ where: { id: userId }, data: { coins: { increment: amount } } });
  }
  const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { coins: true } });
  if (amount !== 0) await tx.coinLedger.create({ data: { userId, amount, reason, balance: u.coins } });
  return u.coins;
}
