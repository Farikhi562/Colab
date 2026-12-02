// In-memory and per server instance: a cost guard, not a hard quota.

export function createRateLimiter(windowMs: number) {
  const hits = new Map<string, number[]>();
  /** Records a hit and returns 0, or returns the seconds to wait when over the limit. */
  return (key: string, max: number, now = Date.now()): number => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return Math.max(1, Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000));
    }
    recent.push(now);
    hits.set(key, recent);
    return 0;
  };
}

export function createTtlCache<T>(ttlMs: number, maxEntries = 100) {
  const store = new Map<string, { value: T; expires: number }>();
  return {
    get(key: string, now = Date.now()): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expires <= now) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T, now = Date.now()) {
      store.delete(key);
      store.set(key, { value, expires: now + ttlMs });
      while (store.size > maxEntries) store.delete(store.keys().next().value as string);
    },
  };
}
