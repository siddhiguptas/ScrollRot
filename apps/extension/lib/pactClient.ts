import type {
  ActivePact,
  CreatePactRequest,
  CreatePactResponse,
  PactEventRequest,
  PublicPactView,
} from "@scrollrot/shared";
import { DEFAULT_PACT_GRACE_MS } from "@scrollrot/shared";

export const DEFAULT_PACT_WEB_BASE_URL = "https://scrollrot.app";

export function normalizeWebBaseUrl(raw?: string): string {
  const candidate = (raw ?? DEFAULT_PACT_WEB_BASE_URL).trim().replace(/\/+$/, "");
  if (!candidate) return DEFAULT_PACT_WEB_BASE_URL;
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === "https:" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return parsed.origin;
    }
  } catch {
    // fallback below
  }
  return DEFAULT_PACT_WEB_BASE_URL;
}

export function getPactPublicUrl(pactId: string, webBaseUrl?: string): string {
  return `${normalizeWebBaseUrl(webBaseUrl)}/pact/${encodeURIComponent(pactId)}`;
}

export async function createRemotePact(
  req: CreatePactRequest,
  webBaseUrl?: string,
): Promise<{ activePact: ActivePact; publicUrl: string; publicView: PublicPactView }> {
  const base = normalizeWebBaseUrl(webBaseUrl);
  const res = await fetch(`${base}/api/pact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });

  const data = (await res.json()) as Partial<CreatePactResponse> & { error?: string };
  if (!res.ok || !data.pact || !data.ownerToken) {
    throw new Error(data.error ?? `Failed to create Pact (${res.status}).`);
  }

  const activePact: ActivePact = {
    pactId: data.pact.pactId,
    ownerToken: data.ownerToken,
    endsAt: data.pact.endsAt,
    broken: false,
    forfeited: false,
    ...(data.pact.stake ? { stake: data.pact.stake } : {}),
    displayName: data.pact.displayName,
    heartbeatEnabled: data.pact.heartbeatEnabled,
    shareExcuseConsent: data.pact.shareExcuseConsent,
    lastHeartbeatSentMs: Date.now(),
    graceWindowMs: data.pact.graceWindowMs ?? DEFAULT_PACT_GRACE_MS,
    webBaseUrl: base,
  };

  return {
    activePact,
    publicUrl: getPactPublicUrl(data.pact.pactId, base),
    publicView: data.pact,
  };
}

export async function sendRemotePactEvent(
  pact: ActivePact,
  payload: Omit<PactEventRequest, "ownerToken">,
): Promise<PublicPactView | null> {
  if (!pact.pactId || !pact.ownerToken) return null;
  const base = normalizeWebBaseUrl(pact.webBaseUrl);
  try {
    const res = await fetch(`${base}/api/pact/${encodeURIComponent(pact.pactId)}/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ownerToken: pact.ownerToken,
        ...payload,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { pact?: PublicPactView };
    return data.pact ?? null;
  } catch {
    // Offline or transient network error; never punish or throw
    return null;
  }
}
