import {
  CURRENT_SCHEMA_VERSION,
  createEmptyDailyStats,
  createInitialStorage,
  getDayKey,
  migrateStorage,
  type DailyStats,
  type DayKey,
  type EpochMs,
  type ScrollRotStorageV1,
} from "@scrollrot/shared";

export const STORAGE_KEY = "scrollrot_state_v1";
const DEFAULT_DEBOUNCE_MS = 350;
const RETENTION_DAYS = 90;

export interface StorageAreaLike {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove?(keys: string | string[]): Promise<void>;
}

export interface StorageSaveResult {
  ok: boolean;
  prunedForQuota: boolean;
  error?: string;
}

export interface ScrollRotStorageOptions {
  area?: StorageAreaLike;
  debounceMs?: number;
  nowFn?: () => EpochMs;
  onQuotaWarning?: (message: string) => void;
}

function getDefaultStorageArea(): StorageAreaLike {
  const globalChrome = globalThis as unknown as {
    chrome?: { storage?: { local?: StorageAreaLike } };
    browser?: { storage?: { local?: StorageAreaLike } };
  };
  const area = globalChrome.browser?.storage?.local ?? globalChrome.chrome?.storage?.local;
  if (!area) {
    throw new Error("Extension storage.local API is unavailable in this environment.");
  }
  return area;
}

function isQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const msg = err.message.toLowerCase();
  return err.name === "QuotaExceededError" || msg.includes("quota") || msg.includes("quota_bytes");
}

function pruneForQuotaRecovery(state: ScrollRotStorageV1, now: EpochMs): ScrollRotStorageV1 {
  const cutoffMs = now - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const sortedDayKeys = Object.keys(state.dailyStats).sort();
  const prunedStats: Record<DayKey, DailyStats> = {};

  for (const key of sortedDayKeys) {
    const entry = state.dailyStats[key];
    if (entry && entry.lastUpdatedMs >= cutoffMs) {
      prunedStats[key] = entry;
    }
  }

  // If still large or nothing was older than 90d, keep only the most recent 14 days
  const remainingKeys = Object.keys(prunedStats).sort();
  if (remainingKeys.length === sortedDayKeys.length && remainingKeys.length > 14) {
    for (const oldKey of remainingKeys.slice(0, remainingKeys.length - 14)) {
      delete prunedStats[oldKey];
    }
  }

  return {
    ...state,
    dailyStats: prunedStats,
    hallOfExcuses: state.hallOfExcuses.slice(-100),
    messageHistory: {
      ...state.messageHistory,
      lastShownIds: state.messageHistory.lastShownIds.slice(-30),
    },
  };
}

export class ScrollRotStorage {
  private readonly area: StorageAreaLike;
  private readonly debounceMs: number;
  private readonly nowFn: () => EpochMs;
  private readonly onQuotaWarning?: (message: string) => void;

  private cache: ScrollRotStorageV1 | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingFlushResolvers: Array<(result: StorageSaveResult) => void> = [];
  private writeChain: Promise<void> = Promise.resolve();

  constructor(options: StorageScrollOptionsCompat = {}) {
    this.area = options.area ?? getDefaultStorageArea();
    this.debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
    this.nowFn = options.nowFn ?? (() => Date.now());
    if (options.onQuotaWarning) {
      this.onQuotaWarning = options.onQuotaWarning;
    }
  }

  async load(): Promise<ScrollRotStorageV1> {
    if (this.cache) {
      return this.cache;
    }

    const now = this.nowFn();
    const rawMap = await this.area.get(STORAGE_KEY);
    const raw = rawMap[STORAGE_KEY];
    const migrated = migrateStorage(raw, now);

    // Persist immediately if storage was empty or upgraded from an older schema version.
    const needsMigrationWrite =
      raw === undefined ||
      typeof raw !== "object" ||
      raw === null ||
      (raw as { schemaVersion?: unknown }).schemaVersion !== CURRENT_SCHEMA_VERSION;

    this.cache = migrated;
    if (needsMigrationWrite) {
      await this.persistNow(migrated);
    }
    return migrated;
  }

  /**
   * Mutates state safely via a serialized queue, updates in-memory cache immediately,
   * and schedules a debounced write to chrome.storage.local.
   */
  async update(
    updater: (draft: ScrollRotStorageV1, now: EpochMs) => ScrollRotStorageV1 | void,
    options: { immediate?: boolean } = {},
  ): Promise<ScrollRotStorageV1> {
    let updatedState!: ScrollRotStorageV1;

    this.writeChain = this.writeChain.then(async () => {
      const current = await this.load();
      const now = this.nowFn();
      const cloned = structuredClone(current);
      const result = updater(cloned, now);
      updatedState = result ?? cloned;
      updatedState.schemaVersion = CURRENT_SCHEMA_VERSION;
      this.cache = updatedState;
    });

    await this.writeChain;

    if (options.immediate) {
      await this.flush();
    } else {
      void this.scheduleFlush();
    }

    return updatedState;
  }

  getOrCreateTodayStats(
    state: ScrollRotStorageV1,
    now: EpochMs = this.nowFn(),
  ): {
    dayKey: DayKey;
    stats: DailyStats;
  } {
    const dayKey = getDayKey(now);
    let stats = state.dailyStats[dayKey];
    if (!stats) {
      stats = createEmptyDailyStats(now);
      state.dailyStats[dayKey] = stats;
    }
    return { dayKey, stats };
  }

  scheduleFlush(): Promise<StorageSaveResult> {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }

    return new Promise<StorageSaveResult>((resolve) => {
      this.pendingFlushResolvers.push(resolve);
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        void this.flush().then((res) => {
          const resolvers = this.pendingFlushResolvers.splice(0);
          for (const r of resolvers) {
            r(res);
          }
        });
      }, this.debounceMs);
    });
  }

  async flush(): Promise<StorageSaveResult> {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    await this.writeChain;
    const state = this.cache ?? (await this.load());
    const result = await this.persistNow(state);

    const resolvers = this.pendingFlushResolvers.splice(0);
    for (const r of resolvers) {
      r(result);
    }
    return result;
  }

  private async persistNow(state: ScrollRotStorageV1): Promise<StorageSaveResult> {
    try {
      await this.area.set({ [STORAGE_KEY]: state });
      return { ok: true, prunedForQuota: false };
    } catch (err) {
      if (!isQuotaError(err)) {
        return {
          ok: false,
          prunedForQuota: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }

      const pruned = pruneForQuotaRecovery(state, this.nowFn());
      this.cache = pruned;
      this.onQuotaWarning?.(
        "Local storage quota hit; pruned old stats (>90d) and trimmed excuse history.",
      );
      try {
        await this.area.set({ [STORAGE_KEY]: pruned });
        return { ok: true, prunedForQuota: true };
      } catch (retryErr) {
        return {
          ok: false,
          prunedForQuota: true,
          error: retryErr instanceof Error ? retryErr.message : String(retryErr),
        };
      }
    }
  }

  invalidateCache(): void {
    this.cache = null;
  }

  async exportJson(): Promise<string> {
    const state = await this.load();
    return JSON.stringify(state, null, 2);
  }

  async resetAll(): Promise<ScrollRotStorageV1> {
    const fresh = createInitialStorage(this.nowFn());
    this.cache = fresh;
    await this.persistNow(fresh);
    return fresh;
  }
}

type StorageScrollOptionsCompat = ScrollRotStorageOptions;
