import { beforeEach, describe, expect, it } from "vitest";
import { POST as createPactRoute } from "../../app/api/pact/route";
import { GET as getPactRoute } from "../../app/api/pact/[id]/route";
import { POST as eventPactRoute } from "../../app/api/pact/[id]/event/route";
import { POST as joinGroupPactRoute } from "../../app/api/pact/[id]/join/route";
import { clearMemoryPactStoreForTests } from "../pactStore";

describe("Pact API routes security, consent & rate limiting", () => {
  beforeEach(() => {
    clearMemoryPactStoreForTests();
  });

  it("creates a non-enumerable 12-char pact, enforces ownerToken auth, and strips private fields", async () => {
    const createReq = new Request("https://scrollrot.app/api/pact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        displayName: "Siddhi",
        durationMinutes: 90,
        stake: "if I break it, I owe chai",
        heartbeatEnabled: true,
        shareExcuseConsent: false,
      }),
    });

    const createRes = await createPactRoute(createReq);
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      pact: { pactId: string; status: string; shareExcuseConsent: boolean };
      ownerToken: string;
    };

    expect(createdJson.pact.pactId.length).toBe(12);
    expect(createdJson.ownerToken.length).toBe(32);
    expect(createdJson.pact.status).toBe("locked");

    // Unauthorized break attempt with wrong ownerToken must fail 403
    const badEventRes = await eventPactRoute(
      new Request(`https://scrollrot.app/api/pact/${createdJson.pact.pactId}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.11" },
        body: JSON.stringify({
          ownerToken: "wrong-token-attempt-1234567890",
          event: "break",
          site: "instagram.com",
          excuse: "Private excuse",
        }),
      }),
      { params: Promise.resolve({ id: createdJson.pact.pactId }) },
    );
    expect(badEventRes.status).toBe(403);

    // Authorized break attempt succeeds, but excuse stays private because shareExcuseConsent=false
    const breakRes = await eventPactRoute(
      new Request(`https://scrollrot.app/api/pact/${createdJson.pact.pactId}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({
          ownerToken: createdJson.ownerToken,
          event: "break",
          site: "instagram.com",
          excuse: "Checking one work reel",
        }),
      }),
      { params: Promise.resolve({ id: createdJson.pact.pactId }) },
    );
    expect(breakRes.status).toBe(200);

    const getRes = await getPactRoute(
      new Request(`https://scrollrot.app/api/pact/${createdJson.pact.pactId}`),
      { params: Promise.resolve({ id: createdJson.pact.pactId }) },
    );
    expect(getRes.status).toBe(200);
    const publicPayload = (await getRes.json()) as {
      pact: Record<string, unknown>;
    };
    expect(publicPayload.pact.status).toBe("broken");
    expect(publicPayload.pact.brokenExcuse).toBeUndefined();
    expect(publicPayload.pact.ownerTokenHash).toBeUndefined();
    expect(publicPayload.pact.webhookUrl).toBeUndefined();
  });

  it("blocks SSRF webhook URLs and rejects invalid Pact IDs", async () => {
    const ssrfRes = await createPactRoute(
      new Request("https://scrollrot.app/api/pact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.20" },
        body: JSON.stringify({
          displayName: "Siddhi",
          durationMinutes: 60,
          heartbeatEnabled: false,
          shareExcuseConsent: false,
          webhookUrl: "http://169.254.169.254/latest/meta-data",
        }),
      }),
    );
    expect(ssrfRes.status).toBe(400);

    const shortIdRes = await getPactRoute(new Request("https://scrollrot.app/api/pact/12345"), {
      params: Promise.resolve({ id: "12345" }),
    });
    expect(shortIdRes.status).toBe(400);
  });

  it("supports honest forfeit without marking broken", async () => {
    const createRes = await createPactRoute(
      new Request("https://scrollrot.app/api/pact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.30" },
        body: JSON.stringify({
          displayName: "Asha",
          durationMinutes: 60,
          heartbeatEnabled: true,
          shareExcuseConsent: false,
        }),
      }),
    );
    const created = (await createRes.json()) as {
      pact: { pactId: string };
      ownerToken: string;
    };

    const forfeitRes = await eventPactRoute(
      new Request(`https://scrollrot.app/api/pact/${created.pact.pactId}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.30" },
        body: JSON.stringify({
          ownerToken: created.ownerToken,
          event: "forfeit",
        }),
      }),
      { params: Promise.resolve({ id: created.pact.pactId }) },
    );
    expect(forfeitRes.status).toBe(200);
    const forfeitJson = (await forfeitRes.json()) as {
      pact: { status: string; broken: boolean; forfeited: boolean };
    };
    expect(forfeitJson.pact.status).toBe("forfeited");
    expect(forfeitJson.pact.broken).toBe(false);
    expect(forfeitJson.pact.forfeited).toBe(true);
  });

  it("rate limits excessive Pact creation per IP with 429", async () => {
    for (let i = 0; i < 15; i += 1) {
      const res = await createPactRoute(
        new Request("https://scrollrot.app/api/pact", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.77" },
          body: JSON.stringify({
            displayName: "Spammer",
            durationMinutes: 30,
            heartbeatEnabled: false,
            shareExcuseConsent: false,
          }),
        }),
      );
      expect(res.status).toBe(201);
    }

    const blocked = await createPactRoute(
      new Request("https://scrollrot.app/api/pact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.77" },
        body: JSON.stringify({
          displayName: "Spammer",
          durationMinutes: 30,
          heartbeatEnabled: false,
          shareExcuseConsent: false,
        }),
      }),
    );
    expect(blocked.status).toBe(429);
  });

  it("supports Group Pacts: friends can join and forfeit/break with per-member tokens", async () => {
    const createRes = await createPactRoute(
      new Request("https://scrollrot.app/api/pact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.88" },
        body: JSON.stringify({
          displayName: "Siddhi",
          durationMinutes: 90,
          isGroup: true,
          heartbeatEnabled: false,
          shareExcuseConsent: false,
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      pact: { pactId: string; isGroup: boolean; members: Array<{ displayName: string }> };
    };
    expect(created.pact.isGroup).toBe(true);
    expect(created.pact.members).toHaveLength(1);

    const joinRes = await joinGroupPactRoute(
      new Request(`https://scrollrot.app/api/pact/${created.pact.pactId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.89" },
        body: JSON.stringify({ displayName: "Rohan" }),
      }),
      { params: Promise.resolve({ id: created.pact.pactId }) },
    );
    expect(joinRes.status).toBe(201);
    const joined = (await joinRes.json()) as {
      pact: { members: Array<{ id: string; displayName: string; status: string }> };
      memberId: string;
      memberToken: string;
    };
    expect(joined.pact.members).toHaveLength(2);
    expect(joined.pact.members[1]?.displayName).toBe("Rohan");

    // Unauthorized status change fails 403
    const badStatusRes = await joinGroupPactRoute(
      new Request(`https://scrollrot.app/api/pact/${created.pact.pactId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.90" },
        body: JSON.stringify({
          action: "status",
          memberId: joined.memberId,
          memberToken: "invalid-member-token-1234567890",
          status: "broken",
        }),
      }),
      { params: Promise.resolve({ id: created.pact.pactId }) },
    );
    expect(badStatusRes.status).toBe(403);

    // Valid member status update succeeds
    const goodStatusRes = await joinGroupPactRoute(
      new Request(`https://scrollrot.app/api/pact/${created.pact.pactId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.89" },
        body: JSON.stringify({
          action: "status",
          memberId: joined.memberId,
          memberToken: joined.memberToken,
          status: "forfeited",
        }),
      }),
      { params: Promise.resolve({ id: created.pact.pactId }) },
    );
    expect(goodStatusRes.status).toBe(200);
    const updatedJson = (await goodStatusRes.json()) as {
      pact: { members: Array<{ status: string }> };
    };
    expect(updatedJson.pact.members[1]?.status).toBe("forfeited");
  });
});
