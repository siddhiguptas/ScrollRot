import { describe, expect, it } from "vitest";
import {
  DEFAULT_PACT_GRACE_MS,
  buildWhatsAppRoastUrl,
  computeLivePactStatus,
  toPublicPactView,
  validateWebhookUrl,
  type PactRecord,
} from "../index.js";

describe("validateWebhookUrl (SSRF prevention)", () => {
  it("allows official Discord and Slack HTTPS webhooks", () => {
    const discord = validateWebhookUrl(
      "https://discord.com/api/webhooks/1234567890/secret-token-abc",
    );
    expect(discord.valid).toBe(true);
    expect(discord.provider).toBe("discord");

    const slack = validateWebhookUrl("https://hooks.slack.com/services/T0000/B0000/secret123");
    expect(slack.valid).toBe(true);
    expect(slack.provider).toBe("slack");
  });

  it("rejects HTTP, localhost, private IPs, metadata endpoints, and credentials", () => {
    expect(validateWebhookUrl("http://discord.com/api/webhooks/123/abc").valid).toBe(false);
    expect(validateWebhookUrl("https://localhost/api/webhooks/123/abc").valid).toBe(false);
    expect(validateWebhookUrl("https://169.254.169.254/latest/meta-data").valid).toBe(false);
    expect(validateWebhookUrl("https://127.0.0.1:8080/api/webhooks/123/abc").valid).toBe(false);
    expect(validateWebhookUrl("https://user:pass@discord.com/api/webhooks/123/abc").valid).toBe(
      false,
    );
    expect(validateWebhookUrl("https://evil.example.com/api/webhooks/123/abc").valid).toBe(false);
    expect(validateWebhookUrl("https://discord.com/not-a-webhook").valid).toBe(false);
  });
});

describe("computeLivePactStatus (5-minute grace window)", () => {
  const base = {
    broken: false,
    forfeited: false,
    endsAt: 1_000_000 + 90 * 60_000,
    heartbeatEnabled: true,
    lastHeartbeatAt: 1_000_000,
    graceWindowMs: DEFAULT_PACT_GRACE_MS,
  };

  it("stays locked within the 5m grace window and marks went_dark after grace expires", () => {
    expect(computeLivePactStatus(base, 1_000_000 + 4 * 60_000).status).toBe("locked");
    expect(computeLivePactStatus(base, 1_000_000 + 5 * 60_000).status).toBe("locked");
    expect(computeLivePactStatus(base, 1_000_000 + 5 * 60_000 + 1).status).toBe("went_dark");
  });

  it("does not trigger went_dark when heartbeat is disabled", () => {
    const noHb = { ...base, heartbeatEnabled: false };
    expect(computeLivePactStatus(noHb, 1_000_000 + 30 * 60_000).status).toBe("locked");
  });

  it("marks completed once endsAt is reached without breaking", () => {
    expect(computeLivePactStatus(base, base.endsAt).status).toBe("completed");
    expect(computeLivePactStatus(base, base.endsAt + 1000).remainingMs).toBe(0);
  });
});

describe("toPublicPactView & WhatsApp roast links", () => {
  it("strips ownerTokenHash, webhookUrl, and unconsented broken excuses", () => {
    const record: PactRecord = {
      pactId: "AbCdEfGhIj12",
      ownerTokenHash: "deadbeef".repeat(8),
      displayName: "Siddhi",
      stake: "I owe chai",
      startedAt: 1000,
      endsAt: 90_000,
      heartbeatEnabled: true,
      shareExcuseConsent: false,
      lastHeartbeatAt: 1000,
      graceWindowMs: DEFAULT_PACT_GRACE_MS,
      broken: true,
      brokenAt: 50_000,
      brokenSite: "instagram.com",
      brokenExcuse: "Just checking a friend reel for two seconds",
      forfeited: false,
      webhookUrl: "https://discord.com/api/webhooks/111/secret",
      expiresAt: 86_401_000,
    };

    const view = toPublicPactView(record, 55_000);
    expect(view.hasWebhook).toBe(true);
    expect(view.brokenExcuse).toBeUndefined();
    expect("ownerTokenHash" in view).toBe(false);
    expect("webhookUrl" in view).toBe(false);

    const consented = toPublicPactView({ ...record, shareExcuseConsent: true }, 55_000);
    expect(consented.brokenExcuse).toBe("Just checking a friend reel for two seconds");

    const waUrl = buildWhatsAppRoastUrl(consented, "https://scrollrot.app/pact/AbCdEfGhIj12");
    expect(waUrl.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(waUrl)).toContain("Siddhi just broke");
    expect(decodeURIComponent(waUrl)).toContain("I owe chai");
  });
});
