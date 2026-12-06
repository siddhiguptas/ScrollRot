import {
  DEFAULT_PACT_GRACE_MS,
  DEFAULT_PACT_TTL_SECONDS,
  MAX_GROUP_MEMBERS,
  MAX_PACT_DURATION_MIN,
  MAX_PACT_EXCUSE_LEN,
  MAX_PACT_NAME_LEN,
  MAX_PACT_STAKE_LEN,
  PACT_ID_LENGTH,
  PACT_OWNER_TOKEN_LENGTH,
  sanitizePactText,
  toPublicPactView,
  validateWebhookUrl,
  type CreatePactRequest,
  type PactEventType,
  type PactGroupMember,
  type PactRecord,
  type PublicPactView,
} from "@scrollrot/shared";

const URL_SAFE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const PACT_ID_PATTERN = /^[A-Za-z0-9_-]{10,32}$/;

interface MemoryEntry {
  value: string;
  expiresAtMs: number;
}

const memoryStore = new Map<string, MemoryEntry>();
const memoryCounters = new Map<string, { count: number; expiresAtMs: number }>();

export const PACT_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

async function upstashCommand<T = unknown>(args: Array<string | number>): Promise<T> {
  const cfg = getUpstashConfig();
  if (!cfg) {
    throw new Error("Upstash Redis is not configured.");
  }
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis HTTP ${res.status}`);
  }
  const json = (await res.json()) as { result?: T; error?: string };
  if (json.error) {
    throw new Error(`Upstash Redis error: ${json.error}`);
  }
  return json.result as T;
}

function purgeExpiredMemory(nowMs: number): void {
  for (const [k, entry] of memoryStore.entries()) {
    if (entry.expiresAtMs <= nowMs) memoryStore.delete(k);
  }
  for (const [k, entry] of memoryCounters.entries()) {
    if (entry.expiresAtMs <= nowMs) memoryCounters.delete(k);
  }
}

export function clearMemoryPactStoreForTests(): void {
  memoryStore.clear();
  memoryCounters.clear();
}

async function kvGet(key: string): Promise<string | null> {
  if (getUpstashConfig()) {
    const val = await upstashCommand<string | null>(["GET", key]);
    return typeof val === "string" ? val : null;
  }
  const nowMs = Date.now();
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= nowMs) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

async function kvSetEx(key: string, ttlSeconds: number, value: string): Promise<void> {
  const safeTtl = Math.max(60, Math.floor(ttlSeconds));
  if (getUpstashConfig()) {
    await upstashCommand(["SET", key, value, "EX", safeTtl]);
    return;
  }
  const nowMs = Date.now();
  if (memoryStore.size > 5000) purgeExpiredMemory(nowMs);
  memoryStore.set(key, {
    value,
    expiresAtMs: nowMs + safeTtl * 1000,
  });
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
}

export async function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const fullKey = `scrollrot:rl:${bucketKey}`;
  if (getUpstashConfig()) {
    const count = await upstashCommand<number>(["INCR", fullKey]);
    if (count === 1) {
      await upstashCommand(["EXPIRE", fullKey, windowSeconds]);
    }
    return {
      allowed: count <= limit,
      count,
      limit,
    };
  }

  const nowMs = Date.now();
  const existing = memoryCounters.get(fullKey);
  if (!existing || existing.expiresAtMs <= nowMs) {
    const entry = { count: 1, expiresAtMs: nowMs + windowSeconds * 1000 };
    memoryCounters.set(fullKey, entry);
    return { allowed: true, count: 1, limit };
  }
  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    count: existing.count,
    limit,
  };
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim().slice(0, 64);
  return "local";
}

function randomUrlSafeString(length: number): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i] ?? 0;
    out += URL_SAFE_ALPHABET[byte & 63];
  }
  return out;
}

export function generatePactId(): string {
  return randomUrlSafeString(PACT_ID_LENGTH);
}

export function generateOwnerToken(): string {
  return randomUrlSafeString(PACT_OWNER_TOKEN_LENGTH);
}

export async function hashOwnerToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyOwnerToken(
  providedToken: string,
  expectedHash: string,
): Promise<boolean> {
  if (!providedToken || providedToken.length < 16 || expectedHash.length !== 64) {
    return false;
  }
  const providedHash = await hashOwnerToken(providedToken);
  if (providedHash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < providedHash.length; i += 1) {
    diff |= providedHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function isValidPactId(pactId: string): boolean {
  return PACT_ID_PATTERN.test(pactId);
}

function pactStorageKey(pactId: string): string {
  return `scrollrot:pact:${pactId}`;
}

export async function getPactRecord(pactId: string): Promise<PactRecord | null> {
  if (!isValidPactId(pactId)) return null;
  const raw = await kvGet(pactStorageKey(pactId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PactRecord;
  } catch {
    return null;
  }
}

export async function getPublicPact(
  pactId: string,
  nowMs: number = Date.now(),
): Promise<PublicPactView | null> {
  const record = await getPactRecord(pactId);
  if (!record) return null;
  return toPublicPactView(record, nowMs);
}

export interface CreatePactValidationError {
  ok: false;
  status: number;
  error: string;
}

export interface CreatePactStoreSuccess {
  ok: true;
  record: PactRecord;
  publicView: PublicPactView;
  ownerToken: string;
}

export async function createPactRecord(
  input: CreatePactRequest,
  nowMs: number = Date.now(),
): Promise<CreatePactStoreSuccess | CreatePactValidationError> {
  const displayName = sanitizePactText(input.displayName, MAX_PACT_NAME_LEN) || "Friend";
  const durationMinutes = Number(input.durationMinutes);
  if (
    !Number.isFinite(durationMinutes) ||
    durationMinutes < 1 ||
    durationMinutes > MAX_PACT_DURATION_MIN
  ) {
    return {
      ok: false,
      status: 400,
      error: `Duration must be between 1 and ${MAX_PACT_DURATION_MIN} minutes.`,
    };
  }

  const stake = sanitizePactText(input.stake, MAX_PACT_STAKE_LEN);
  let normalizedWebhook: string | undefined;
  if (input.webhookUrl?.trim()) {
    const webhookCheck = validateWebhookUrl(input.webhookUrl);
    if (!webhookCheck.valid || !webhookCheck.normalizedUrl) {
      return {
        ok: false,
        status: 400,
        error: webhookCheck.reason ?? "Invalid webhook URL.",
      };
    }
    normalizedWebhook = webhookCheck.normalizedUrl;
  }

  const pactId = generatePactId();
  const ownerToken = generateOwnerToken();
  const ownerTokenHash = await hashOwnerToken(ownerToken);

  const startedAt = nowMs;
  const endsAt = startedAt + Math.round(durationMinutes * 60_000);
  const expiresAt = startedAt + DEFAULT_PACT_TTL_SECONDS * 1000;

  const isGroup = Boolean(input.isGroup);
  const initialMembers: PactGroupMember[] = isGroup
    ? [
        {
          id: "host",
          displayName,
          status: "locked",
          joinedAt: startedAt,
          updatedAt: startedAt,
        },
      ]
    : [];

  const record: PactRecord = {
    pactId,
    ownerTokenHash,
    displayName,
    ...(stake ? { stake } : {}),
    ...(isGroup ? { isGroup: true, members: initialMembers } : {}),
    startedAt,
    endsAt,
    heartbeatEnabled: Boolean(input.heartbeatEnabled),
    shareExcuseConsent: Boolean(input.shareExcuseConsent),
    lastHeartbeatAt: startedAt,
    graceWindowMs: DEFAULT_PACT_GRACE_MS,
    broken: false,
    forfeited: false,
    ...(normalizedWebhook ? { webhookUrl: normalizedWebhook } : {}),
    expiresAt,
  };

  await kvSetEx(pactStorageKey(pactId), DEFAULT_PACT_TTL_SECONDS, JSON.stringify(record));

  return {
    ok: true,
    record,
    publicView: toPublicPactView(record, nowMs),
    ownerToken,
  };
}

export async function dispatchPactWebhook(
  record: PactRecord,
  event: Extract<PactEventType, "break" | "forfeit">,
  site?: string,
  excuse?: string,
): Promise<boolean> {
  if (!record.webhookUrl) return false;
  const check = validateWebhookUrl(record.webhookUrl);
  if (!check.valid || !check.normalizedUrl || !check.provider) return false;

  const stakeText = record.stake ? ` Stake: ${record.stake}` : "";
  const excuseText = record.shareExcuseConsent && excuse ? ` Excuse: "${excuse}"` : "";
  const siteText = site ? ` (${site})` : "";

  const headline =
    event === "break"
      ? `🔴 **${record.displayName}** broke their ScrollRot focus pact${siteText}.${excuseText}${stakeText}`
      : `🤝 **${record.displayName}** forfeited their ScrollRot focus pact honestly.${stakeText}`;

  const payload =
    check.provider === "discord"
      ? {
          username: "ScrollRot Pact",
          content: headline,
        }
      : {
          text: headline.replace(/\*\*/g, "*"),
        };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(check.normalizedUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export interface ApplyPactEventResult {
  ok: true;
  publicView: PublicPactView;
  webhookDispatched: boolean;
}

export interface ApplyPactEventError {
  ok: false;
  status: number;
  error: string;
}

export async function applyPactEvent(
  pactId: string,
  ownerToken: string,
  event: PactEventType,
  details?: { site?: string; excuse?: string },
  nowMs: number = Date.now(),
): Promise<ApplyPactEventResult | ApplyPactEventError> {
  const record = await getPactRecord(pactId);
  if (!record) {
    return { ok: false, status: 404, error: "Pact not found or expired." };
  }

  const authorized = await verifyOwnerToken(ownerToken, record.ownerTokenHash);
  if (!authorized) {
    return { ok: false, status: 403, error: "Invalid pact owner token." };
  }

  let webhookDispatched = false;
  const cleanSite = sanitizePactText(details?.site, 64);
  const cleanExcuse = sanitizePactText(details?.excuse, MAX_PACT_EXCUSE_LEN);

  if (event === "heartbeat") {
    if (!record.broken && !record.forfeited) {
      record.lastHeartbeatAt = nowMs;
    }
  } else if (event === "break") {
    if (!record.broken && !record.forfeited) {
      record.broken = true;
      record.brokenAt = nowMs;
      if (record.isGroup && record.members?.[0]?.id === "host") {
        record.members[0] = {
          ...record.members[0],
          status: "broken",
          updatedAt: nowMs,
        };
      }
      if (cleanSite) record.brokenSite = cleanSite;
      if (record.shareExcuseConsent && cleanExcuse) {
        record.brokenExcuse = cleanExcuse;
      }
      webhookDispatched = await dispatchPactWebhook(
        record,
        "break",
        cleanSite || undefined,
        cleanExcuse || undefined,
      );
    }
  } else if (event === "forfeit") {
    if (!record.broken && !record.forfeited) {
      record.forfeited = true;
      record.forfeitedAt = nowMs;
      if (record.isGroup && record.members?.[0]?.id === "host") {
        record.members[0] = {
          ...record.members[0],
          status: "forfeited",
          updatedAt: nowMs,
        };
      }
      webhookDispatched = await dispatchPactWebhook(record, "forfeit");
    }
  } else {
    return { ok: false, status: 400, error: "Unsupported pact event." };
  }

  const remainingTtlSec = Math.max(60, Math.ceil((record.expiresAt - nowMs) / 1000));
  await kvSetEx(pactStorageKey(pactId), remainingTtlSec, JSON.stringify(record));

  return {
    ok: true,
    publicView: toPublicPactView(record, nowMs),
    webhookDispatched,
  };
}

function groupMemberHashKey(pactId: string, memberId: string): string {
  return `scrollrot:pact:${pactId}:member:${memberId}`;
}

export async function joinGroupPact(
  pactId: string,
  displayNameInput: string,
  nowMs: number = Date.now(),
): Promise<
  | { ok: true; publicView: PublicPactView; memberId: string; memberToken: string }
  | { ok: false; status: number; error: string }
> {
  const record = await getPactRecord(pactId);
  if (!record) {
    return { ok: false, status: 404, error: "Pact not found or expired." };
  }
  if (!record.isGroup) {
    return { ok: false, status: 400, error: "This Pact is not a Group Pact." };
  }
  const members = record.members ?? [];
  if (members.length >= MAX_GROUP_MEMBERS) {
    return { ok: false, status: 400, error: `Group Pact is full (${MAX_GROUP_MEMBERS} max).` };
  }

  const displayName = sanitizePactText(displayNameInput, MAX_PACT_NAME_LEN) || "Friend";
  const memberId = randomUrlSafeString(8);
  const memberToken = generateOwnerToken();
  const memberHash = await hashOwnerToken(memberToken);

  const member: PactGroupMember = {
    id: memberId,
    displayName,
    status: "locked",
    joinedAt: nowMs,
    updatedAt: nowMs,
  };
  record.members = [...members, member];

  const remainingTtlSec = Math.max(60, Math.ceil((record.expiresAt - nowMs) / 1000));
  await Promise.all([
    kvSetEx(pactStorageKey(pactId), remainingTtlSec, JSON.stringify(record)),
    kvSetEx(groupMemberHashKey(pactId, memberId), remainingTtlSec, memberHash),
  ]);

  return {
    ok: true,
    publicView: toPublicPactView(record, nowMs),
    memberId,
    memberToken,
  };
}

export async function updateGroupMemberStatus(
  pactId: string,
  memberId: string,
  memberToken: string,
  status: "broken" | "forfeited",
  nowMs: number = Date.now(),
): Promise<
  { ok: true; publicView: PublicPactView } | { ok: false; status: number; error: string }
> {
  if (!/^[A-Za-z0-9_-]{3,16}$/.test(memberId)) {
    return { ok: false, status: 400, error: "Invalid member ID." };
  }
  const expectedHash = await kvGet(groupMemberHashKey(pactId, memberId));
  if (!expectedHash) {
    return { ok: false, status: 403, error: "Invalid member credentials." };
  }
  const valid = await verifyOwnerToken(memberToken, expectedHash);
  if (!valid) {
    return { ok: false, status: 403, error: "Invalid member token." };
  }

  const record = await getPactRecord(pactId);
  if (!record || !record.isGroup) {
    return { ok: false, status: 404, error: "Group Pact not found." };
  }

  record.members = (record.members ?? []).map((m) =>
    m.id === memberId ? { ...m, status, updatedAt: nowMs } : m,
  );
  const remainingTtlSec = Math.max(60, Math.ceil((record.expiresAt - nowMs) / 1000));
  await kvSetEx(pactStorageKey(pactId), remainingTtlSec, JSON.stringify(record));

  return { ok: true, publicView: toPublicPactView(record, nowMs) };
}
