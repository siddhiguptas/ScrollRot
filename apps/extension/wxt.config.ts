import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

/**
 * WXT configuration for ScrollRot (Manifest V3 across Chrome, Brave, Edge, Arc, and Firefox).
 *
 * Permission rationale (least privilege, zero data exfiltration):
 * - `storage`: Persist local-first settings, dailyStats, hallOfExcuses, and schema migrations in chrome.storage.local.
 * - `alarms`: Wake the stateless MV3 service worker periodically for day-rollover checks and stale-heartbeat cleanup (never setInterval).
 * - `idle`: Pause active rot timer when the OS is idle/locked and no video is playing.
 * - `host_permissions` (P0 only):
 *   - `*://*.instagram.com/*`, `*://*.youtube.com/*`, `*://*.tiktok.com/*`: Inject surgical DOM rules, rot filters, and Shadow DOM HUD.
 * - `optional_host_permissions` (P1, requested at runtime only if user enables):
 *   - `*://*.x.com/*`, `*://*.twitter.com/*`, `*://*.reddit.com/*`, `*://*.linkedin.com/*`, `*://*.facebook.com/*`.
 */
export default defineConfig({
  manifestVersion: 3,
  vite: () => ({
    plugins: [preact(), tailwindcss()],
  }),
  hooks: {
    "entrypoints:found": (wxt, entrypoints) => {
      const contentDir = resolve(wxt.config.entrypointsDir, "content");
      try {
        const files = readdirSync(contentDir);
        for (const file of files) {
          const match = /^([a-z0-9_-]+)\.content\.[jt]sx?$/i.exec(file);
          if (!match) continue;
          const name = match[1]!;
          const inputPath = resolve(contentDir, file);
          if (!entrypoints.some((e) => e.inputPath === inputPath)) {
            entrypoints.push({
              name,
              inputPath,
              type: "content-script",
            });
          }
        }
      } catch {
        // content/ directory optional
      }
    },
  },
  manifest: ({ browser }) => ({
    name: "ScrollRot — Break the Loop",
    short_name: "ScrollRot",
    description:
      "Local-first focus extension that strips dopamine traps and makes doomscroll feeds visibly rot as your daily budget runs out.",
    version: "0.1.0",
    permissions: ["storage", "alarms", "idle", "scripting"],
    host_permissions: ["*://*.instagram.com/*", "*://*.youtube.com/*", "*://*.tiktok.com/*"],
    optional_host_permissions: [
      "*://*.x.com/*",
      "*://*.twitter.com/*",
      "*://*.reddit.com/*",
      "*://*.linkedin.com/*",
      "*://*.facebook.com/*",
    ],
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "scrollrot@scrollrot.app",
              strict_min_version: "121.0",
              data_collection_permissions: {
                required: ["none"],
              },
            },
          },
        }
      : {}),
  }),
});
