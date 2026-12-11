interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __autopsyCache?: Map<string, CacheEntry<unknown>>;
};

const store: Map<string, CacheEntry<unknown>> =
  g.__autopsyCache ?? new Map<string, CacheEntry<unknown>>();
g.__autopsyCache = store;

export async function getOrFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const value = await fetcher();
  store.set(key, { value, expiresAt: now + ttlMs });

  if (store.size > 400) {
    for (const [k, v] of store.entries()) {
      if (v.expiresAt <= now) store.delete(k);
    }
  }
  return value;
}
