import type { EpochMs } from "./types.js";

export type PactStatus = "locked" | "went_dark" | "broken" | "forfeited" | "completed";

export const DEFAULT_PACT_TTL_SECONDS = 24 * 60 * 60; // 24h auto-expiry
export const DEFAULT_PACT_GRACE_MS = 5 * 60 * 1000; // 5m grace window against sleep/offline false breaks
export const PACT_ID_LENGTH = 12; // >= 10 URL-safe random chars to prevent enumeration
export const PACT_OWNER_TOKEN_LENGTH = 32;

export const MAX_PACT_NAME_LEN = 32;
export const MAX_PACT_STAKE_LEN = 120;
export const MAX_PACT_EXCUSE_LEN = 220;
export const MAX_PACT_DURATION_MIN = 12 * 60;
export const MAX_GROUP_MEMBERS = 12;

export interface PactGroupMember {
  id: string;
  displayName: string;
  status: "locked" | "broken" | "forfeited" | "completed";
  joinedAt: EpochMs;
  updatedAt: EpochMs;
}

export interface PactRecord {
  pactId: string;
  ownerTokenHash: string;
  displayName: string;
  stake?: string;
  isGroup?: boolean;
  members?: PactGroupMember[];
  startedAt: EpochMs;
  endsAt: EpochMs;
  heartbeatEnabled: boolean;
  shareExcuseConsent: boolean;
  lastHeartbeatAt: EpochMs;
  graceWindowMs: number;
  broken: boolean;
  brokenAt?: EpochMs;
  brokenSite?: string;
  brokenExcuse?: string;
  forfeited: boolean;
  forfeitedAt?: EpochMs;
  webhookUrl?: string;
  expiresAt: EpochMs;
}

export interface PublicPactView {
  pactId: string;
  displayName: string;
  stake?: string;
  isGroup: boolean;
  members: PactGroupMember[];
  startedAt: EpochMs;
  endsAt: EpochMs;
  heartbeatEnabled: boolean;
  shareExcuseConsent: boolean;
  lastHeartbeatAt: EpochMs;
  graceWindowMs: number;
  broken: boolean;
  brokenAt?: EpochMs;
  brokenSite?: string;
  brokenExcuse?: string;
  forfeited: boolean;
  forfeitedAt?: EpochMs;
  hasWebhook: boolean;
  status: PactStatus;
  remainingMs: number;
  expiresAt: EpochMs;
}

export interface CreatePactRequest {
  displayName: string;
  durationMinutes: number;
  stake?: string;
  isGroup?: boolean;
  heartbeatEnabled: boolean;
  shareExcuseConsent: boolean;
  webhookUrl?: string;
}

export interface CreatePactResponse {
  pact: PublicPactView;
  ownerToken: string;
}

export type PactEventType = "heartbeat" | "break" | "forfeit";

export interface PactEventRequest {
  ownerToken: string;
  event: PactEventType;
  site?: string;
  excuse?: string;
}

const ALLOWED_WEBHOOK_RULES: ReadonlyArray<{
  hosts: readonly string[];
  pathPrefix: string;
  provider: "discord" | "slack";
}> = [
  {
    hosts: ["discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"],
    pathPrefix: "/api/webhooks/",
    provider: "discord",
  },
  {
    hosts: ["hooks.slack.com"],
    pathPrefix: "/services/",
    provider: "slack",
  },
];

const IPV4_OR_IPV6_RE = /^(?:\d{1,3}\.){3}\d{1,3}$|^\[.*\]$|^[\da-f:]+$/i;

export interface WebhookValidationResult {
  valid: boolean;
  provider?: "discord" | "slack";
  normalizedUrl?: string;
  reason?: string;
}

/**
 * Strict SSRF-safe allowlist validation for Pact Discord/Slack webhooks.
 */
export function validateWebhookUrl(rawUrl: string): WebhookValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: "Webhook URL cannot be empty." };
  }
  if (trimmed.length > 512) {
    return { valid: false, reason: "Webhook URL exceeds maximum length." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Invalid webhook URL format." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "Only HTTPS webhooks are permitted." };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: "Credentials in webhook URLs are forbidden." };
  }
  if (parsed.port && parsed.port !== "443") {
    return { valid: false, reason: "Non-standard ports are forbidden." };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    IPV4_OR_IPV6_RE.test(hostname)
  ) {
    return { valid: false, reason: "Local or IP-literal webhook targets are forbidden." };
  }

  for (const rule of ALLOWED_WEBHOOK_RULES) {
    if (rule.hosts.includes(hostname)) {
      if (
        !parsed.pathname.startsWith(rule.pathPrefix) ||
        parsed.pathname.length <= rule.pathPrefix.length + 4
      ) {
        return {
          valid: false,
          reason: `Webhook path must start with ${rule.pathPrefix} for ${rule.provider}.`,
        };
      }
      // Strip hash/query noise beyond safe query parameters
      parsed.hash = "";
      return {
        valid: true,
        provider: rule.provider,
        normalizedUrl: parsed.toString(),
      };
    }
  }

  return {
    valid: false,
    reason:
      "Only official Discord (discord.com) and Slack (hooks.slack.com) webhooks are supported.",
  };
}

export function sanitizePactText(input: string | undefined, maxLen: number): string {
  if (!input) return "";
  let cleaned = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    cleaned += code < 32 || code === 127 ? " " : input[i];
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

/**
 * Pure status derivation enforcing the 5-minute grace window so temporary
 * laptop sleep or flaky Wi-Fi triggers `went_dark` instead of a false `broken`.
 */
export function computeLivePactStatus(
  pact: Pick<
    PactRecord,
    "broken" | "forfeited" | "endsAt" | "heartbeatEnabled" | "lastHeartbeatAt" | "graceWindowMs"
  >,
  nowMs: EpochMs = Date.now(),
): { status: PactStatus; remainingMs: number } {
  const remainingMs = Math.max(0, pact.endsAt - nowMs);
  if (pact.broken) {
    return { status: "broken", remainingMs };
  }
  if (pact.forfeited) {
    return { status: "forfeited", remainingMs };
  }
  if (nowMs >= pact.endsAt) {
    return { status: "completed", remainingMs: 0 };
  }
  if (pact.heartbeatEnabled && nowMs - pact.lastHeartbeatAt > pact.graceWindowMs) {
    return { status: "went_dark", remainingMs };
  }
  return { status: "locked", remainingMs };
}

/**
 * Strips private fields (ownerTokenHash, webhookUrl, and unconsented excuses)
 * before sending Pact data to any unauthenticated GET viewer or client.
 */
export function toPublicPactView(record: PactRecord, nowMs: EpochMs = Date.now()): PublicPactView {
  const { status, remainingMs } = computeLivePactStatus(record, nowMs);
  const members = (record.members ?? []).map((m) =>
    m.status === "locked" && nowMs >= record.endsAt ? { ...m, status: "completed" as const } : m,
  );
  return {
    pactId: record.pactId,
    displayName: record.displayName,
    ...(record.stake ? { stake: record.stake } : {}),
    isGroup: Boolean(record.isGroup),
    members,
    startedAt: record.startedAt,
    endsAt: record.endsAt,
    heartbeatEnabled: record.heartbeatEnabled,
    shareExcuseConsent: record.shareExcuseConsent,
    lastHeartbeatAt: record.lastHeartbeatAt,
    graceWindowMs: record.graceWindowMs,
    broken: record.broken,
    ...(record.brokenAt !== undefined ? { brokenAt: record.brokenAt } : {}),
    ...(record.brokenSite ? { brokenSite: record.brokenSite } : {}),
    ...(record.shareExcuseConsent && record.brokenExcuse
      ? { brokenExcuse: record.brokenExcuse }
      : {}),
    forfeited: record.forfeited,
    ...(record.forfeitedAt !== undefined ? { forfeitedAt: record.forfeitedAt } : {}),
    hasWebhook: Boolean(record.webhookUrl),
    status,
    remainingMs,
    expiresAt: record.expiresAt,
  };
}

/**
 * Builds a pre-filled WhatsApp share link triggered ONLY by a friend clicking
 * on the public /pact/[id] page (never automated or spammy).
 */
export function buildWhatsAppRoastUrl(
  pact: Pick<
    PublicPactView,
    "displayName" | "status" | "stake" | "brokenExcuse" | "shareExcuseConsent" | "pactId"
  >,
  pactPageUrl: string,
): string {
  const name = pact.displayName || "Friend";
  let line: string;
  if (pact.status === "broken") {
    const stakePart = pact.stake ? ` Remember the stake: "${pact.stake}" 👀` : "";
    const excusePart =
      pact.shareExcuseConsent && pact.brokenExcuse ? ` Their excuse: "${pact.brokenExcuse}".` : "";
    line = `${name} just broke their ScrollRot focus pact! 💀${excusePart}${stakePart}`;
  } else if (pact.status === "went_dark") {
    line = `Hey ${name}, your ScrollRot pact heartbeat went dark — everything okay or did Reels win? 👀`;
  } else if (pact.status === "forfeited") {
    line = `${name} forfeited their focus pact honestly. Respect for not faking it 🤝`;
  } else if (pact.status === "completed") {
    line = `${name} actually survived their ScrollRot focus pact! 🏆`;
  } else {
    const stakePart = pact.stake ? ` (Stakes: ${pact.stake})` : "";
    line = `Watching your ScrollRot focus pact, ${name} — stay locked in! 🔒${stakePart}`;
  }
  const text = `${line} ${pactPageUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
