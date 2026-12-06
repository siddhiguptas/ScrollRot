import { createDefaultFeatureFlags, type FeatureFlags } from "@scrollrot/shared";

/**
 * Resolves deployment feature flags for @scrollrot/web so every P1/P2 module
 * can ship or roll back independently via NEXT_PUBLIC_SCROLLROT_DISABLED_FLAGS
 * (comma-separated keys, e.g. "yearlyWrapped,groupPacts").
 */
export function getWebFeatureFlags(): FeatureFlags {
  const disabledRaw = process.env.NEXT_PUBLIC_SCROLLROT_DISABLED_FLAGS ?? "";
  const disabled = new Set(
    disabledRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

  return createDefaultFeatureFlags({
    p1Sites: !disabled.has("p1Sites"),
    receiptVsFriend: !disabled.has("receiptVsFriend"),
    weeklySundayReceipt: !disabled.has("weeklySundayReceipt"),
    happyHour: !disabled.has("happyHour"),
    rottyMascot: !disabled.has("rottyMascot"),
    curatedExcuseOfDay: !disabled.has("curatedExcuseOfDay"),
    yearlyWrapped: !disabled.has("yearlyWrapped"),
    groupPacts: !disabled.has("groupPacts"),
    onDeviceAiRoasts: !disabled.has("onDeviceAiRoasts"),
  });
}
