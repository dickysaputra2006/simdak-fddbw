interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Cache memori di sisi server untuk mempercepat pembacaan batch Google Sheets.
 * Dibatalkan (invalidate) secara otomatis setiap kali ada penulisan.
 */
export class GoogleReadCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly ttlMs: number;
  private readonly nowFn: () => number;

  constructor(ttlMs = 5_000, nowFn: () => number = () => Date.now()) {
    this.ttlMs = ttlMs;
    this.nowFn = nowFn;
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }
    if (this.nowFn() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, customTtlMs?: number): void {
    const ttl = customTtlMs ?? this.ttlMs;
    this.store.set(key, {
      value,
      expiresAt: this.nowFn() + ttl,
    });
  }

  invalidateAll(): void {
    this.store.clear();
  }
}
