import { describe, expect, it, vi } from "vitest";
import { CURRENT_SCHEMA_VERSION, createEmptyDailyStats } from "@scrollrot/shared";
import { STORAGE_KEY, ScrollRotStorage, type StorageAreaLike } from "../storage.js";

function createMemoryArea(initial: Record<string, unknown> = {}): {
  area: StorageAreaLike;
  store: Record<string, unknown>;
  setCalls: number;
  getSetCalls: () => number;
} {
  const store: Record<string, unknown> = { ...initial };
  let setCalls = 0;

  const area: StorageAreaLike = {
    get(keys) {
      if (typeof keys === "string") {
        return Promise.resolve(keys in store ? { [keys]: store[keys] } : {});
      }
      return Promise.resolve({ ...store });
    },
    set(items) {
      setCalls += 1;
      Object.assign(store, items);
      return Promise.resolve();
    },
  };

  return {
    area,
    store,
    setCalls,
    getSetCalls: () => setCalls,
  };
}

describe("ScrollRotStorage", () => {
  it("initializes fresh state and persists schemaVersion=1 on first load", async () => {
    const mem = createMemoryArea();
    const now = 1796540000000;
    const storage = new ScrollRotStorage({ area: mem.area, nowFn: () => now });

    const state = await storage.load();
    expect(state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(state.installedAtMs).toBe(now);
    expect(mem.getSetCalls()).toBe(1);
    expect(mem.store[STORAGE_KEY]).toBeDefined();
  });

  it("migrates legacy v0 storage and preserves valid settings", async () => {
    const mem = createMemoryArea({
      [STORAGE_KEY]: {
        schemaVersion: 0,
        settings: {
          mode: "tech",
          hinglish: true,
        },
      },
    });

    const storage = new ScrollRotStorage({ area: mem.area, nowFn: () => 1796540000000 });
    const loaded = await storage.load();

    expect(loaded.schemaVersion).toBe(1);
    expect(loaded.settings.mode).toBe("tech");
    expect(loaded.settings.hinglish).toBe(true);
    expect(mem.getSetCalls()).toBe(1);
  });

  it("debounces rapid updates into a single storage write", async () => {
    vi.useFakeTimers();
    try {
      const mem = createMemoryArea();
      const storage = new ScrollRotStorage({
        area: mem.area,
        debounceMs: 200,
        nowFn: () => 1796540000000,
      });

      await storage.load();
      const initialWrites = mem.getSetCalls();

      await storage.update((draft) => {
        draft.settings.hinglish = true;
      });
      await storage.update((draft) => {
        draft.settings.tone = "gentle";
      });
      await storage.update((draft) => {
        draft.hallOfExcuses.push({
          id: "e1",
          ts: 1796540000000,
          site: "instagram.com",
          text: "checking one dm from riya",
          mission: "reply to dm",
        });
      });

      // Debounce has not fired yet
      expect(mem.getSetCalls()).toBe(initialWrites);

      await vi.advanceTimersByTimeAsync(250);
      expect(mem.getSetCalls()).toBe(initialWrites + 1);

      const persisted = mem.store[STORAGE_KEY] as { settings: { tone: string; hinglish: boolean } };
      expect(persisted.settings.tone).toBe("gentle");
      expect(persisted.settings.hinglish).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("recovers from storage quota errors by pruning old dailyStats (>90d) and retrying", async () => {
    const now = 1796540000000;
    const oldMs = now - 120 * 24 * 60 * 60 * 1000;
    const warnings: string[] = [];

    let failOnce = true;
    const stored: Record<string, unknown> = {
      [STORAGE_KEY]: {
        schemaVersion: 1,
        installedAtMs: oldMs,
        dailyStats: {
          "2026-08-01": { ...createEmptyDailyStats(oldMs), lastUpdatedMs: oldMs },
          "2026-12-06": { ...createEmptyDailyStats(now), lastUpdatedMs: now },
        },
      },
    };

    const quotaArea: StorageAreaLike = {
      get(keys) {
        if (typeof keys === "string") {
          return Promise.resolve(keys in stored ? { [keys]: stored[keys] } : {});
        }
        return Promise.resolve({ ...stored });
      },
      set(items) {
        if (failOnce) {
          failOnce = false;
          const err = new Error("QUOTA_BYTES quota exceeded");
          err.name = "QuotaExceededError";
          return Promise.reject(err);
        }
        Object.assign(stored, items);
        return Promise.resolve();
      },
    };

    const storage = new ScrollRotStorage({
      area: quotaArea,
      nowFn: () => now,
      onQuotaWarning: (msg) => warnings.push(msg),
    });

    await storage.load();
    await storage.update(
      (draft) => {
        draft.settings.rotEnabled = true;
      },
      { immediate: true },
    );

    expect(warnings.length).toBe(1);
    const saved = stored[STORAGE_KEY] as { dailyStats: Record<string, unknown> };
    expect(saved.dailyStats["2026-08-01"]).toBeUndefined();
    expect(saved.dailyStats["2026-12-06"]).toBeDefined();
  });
});
