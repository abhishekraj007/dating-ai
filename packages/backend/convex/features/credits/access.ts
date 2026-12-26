import type { QueryCtx, MutationCtx } from "../../_generated/server";
import { CREDITS_PRICING } from "./pricing";

/**
 * Returns true if the user can send chat messages:
 * - Active Pro subscribers
 * - Legacy/admin-granted balances at or above PAID_CREDIT_CHAT_THRESHOLD
 * - Any user with credits > 0 who has at least one paid credit order
 * Free users with only daily check-in credits (< threshold and no paid orders) stay gated.
 */
export async function canUserAccessChat(
  ctx: QueryCtx | MutationCtx,
  userId: string,
  credits: number,
  isPremium: boolean,
): Promise<boolean> {
  if (isPremium) {
    return true;
  }
  if (credits >= CREDITS_PRICING.PAID_CREDIT_CHAT_THRESHOLD) {
    return true;
  }
  if (credits <= 0) {
    return false;
  }
  const paidOrder = await ctx.db
    .query("orders")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.eq(q.field("status"), "paid"))
    .first();
  return paidOrder !== null;
}
