// Sliding window: at most `max` hits per `windowMs` per key. hit() returns 0 if allowed, else ms to wait.
export function createLimiter(max, windowMs, now = Date.now) {
  const hits = new Map();
  return {
    hit(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (recent.length >= max) { hits.set(key, recent); return windowMs - (t - recent[0]); }
      recent.push(t);
      hits.set(key, recent);
      return 0;
    },
    prune() {
      const t = now();
      for (const [k, v] of hits) if (v.every((x) => t - x >= windowMs)) hits.delete(k);
    },
  };
}
