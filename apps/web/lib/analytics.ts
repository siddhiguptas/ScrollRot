export type WebAnalyticsEvent =
  | "try_rot_completed"
  | "receipt_generated"
  | "receipt_png_downloaded"
  | "receipt_shared"
  | "vs_opened"
  | "get_clicked"
  | "onboarding_completed"
  | "day7_retained"
  | "uninstall_feedback";

/**
 * Privacy-friendly web analytics dispatcher (Plausible / Umami compatible).
 * Strictly web-funnel only; never stores cookies or tracks extension browsing.
 */
export function trackWebEvent(
  event: WebAnalyticsEvent,
  props?: Record<string, string | number>,
): void {
  if (typeof window === "undefined") {
    return;
  }
  const w = window as unknown as {
    plausible?: (name: string, opts?: { props?: Record<string, string | number> }) => void;
    umami?: { track?: (name: string, data?: Record<string, string | number>) => void };
  };
  try {
    w.plausible?.(event, props ? { props } : undefined);
    w.umami?.track?.(event, props);
  } catch {
    // Ignore blocked analytics scripts (adblockers, etc.)
  }
}
