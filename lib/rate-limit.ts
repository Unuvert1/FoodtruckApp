// Fixed-window rate limiting, in module memory.
//
// Honest caveat: each serverless instance has its own map, so this is a speed
// bump rather than a wall. For the vendor-only geocoder that is adequate. For
// checkout it raises the cost of exhausting a stop's seats from free to
// tedious, which together with the hourly sweep that releases unpaid holds is
// the proportionate answer at this size. The upgrade path is a table or
// Upstash Redis behind the same `take()` signature.

type Limits = { perMinute: number; perDay: number };
export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function createRateLimiter({ perMinute, perDay }: Limits, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();

  return {
    take(key: string): RateLimitResult {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((at) => t - at < DAY);
      const lastMinute = recent.filter((at) => t - at < MINUTE);

      if (lastMinute.length >= perMinute) {
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((lastMinute[0] + MINUTE - t) / 1000)) };
      }
      if (recent.length >= perDay) {
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + DAY - t) / 1000)) };
      }

      recent.push(t);
      hits.set(key, recent);
      // Keep the map from growing forever: drop trucks that have gone quiet.
      if (hits.size > 500) for (const [k, v] of hits) if (v.every((at) => t - at >= DAY)) hits.delete(k);
      return { ok: true };
    },
  };
}

/** Address lookups, per truck. Protects the provider's quota, not us. */
export const geoRateLimiter = createRateLimiter({ perMinute: 30, perDay: 400 });

/**
 * Orders placed, per caller.
 *
 * Creating an order reserves a pickup seat before any payment, so an
 * unthrottled checkout lets anyone sell out a stop for free. Generous enough
 * that a family ordering separately from one phone hotspot never notices.
 */
export const checkoutRateLimiter = createRateLimiter({ perMinute: 5, perDay: 60 });
