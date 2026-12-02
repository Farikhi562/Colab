// One per-user AI budget shared by every AI feature (best-effort, per server instance).
import { createRateLimiter } from "./limits";

const rateLimit = createRateLimiter(60 * 60 * 1000);

const hourlyLimit = () => {
  const value = Number(process.env.AI_RATE_LIMIT_PER_HOUR);
  return Number.isInteger(value) && value > 0 ? value : 10;
};

/** Spends one request. Returns an error message when the user is over the limit. */
export function takeAiSlot(userId: string): string | null {
  const wait = rateLimit(userId, hourlyLimit());
  return wait ? `Batas ${hourlyLimit()} permintaan AI per jam tercapai. Coba lagi ${Math.ceil(wait / 60)} menit lagi.` : null;
}
