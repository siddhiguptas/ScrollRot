import { NextResponse } from "next/server";
import type { CreatePactRequest } from "@scrollrot/shared";
import {
  PACT_CORS_HEADERS,
  checkRateLimit,
  createPactRecord,
  extractClientIp,
} from "../../../lib/pactStore";

export const runtime = "nodejs";

const CREATE_PACT_LIMIT_PER_HOUR = 15;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PACT_CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rate = await checkRateLimit(`create:${ip}`, CREATE_PACT_LIMIT_PER_HOUR, 3600);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Take a breath and try again later." },
        { status: 429, headers: PACT_CORS_HEADERS },
      );
    }

    const body = (await request.json()) as Partial<CreatePactRequest>;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400, headers: PACT_CORS_HEADERS },
      );
    }

    const created = await createPactRecord({
      displayName: typeof body.displayName === "string" ? body.displayName : "Friend",
      durationMinutes: Number(body.durationMinutes ?? 60),
      ...(typeof body.stake === "string" ? { stake: body.stake } : {}),
      ...(typeof body.isGroup === "boolean" ? { isGroup: body.isGroup } : {}),
      heartbeatEnabled: Boolean(body.heartbeatEnabled),
      shareExcuseConsent: Boolean(body.shareExcuseConsent),
      ...(typeof body.webhookUrl === "string" ? { webhookUrl: body.webhookUrl } : {}),
    });

    if (!created.ok) {
      return NextResponse.json(
        { error: created.error },
        { status: created.status, headers: PACT_CORS_HEADERS },
      );
    }

    return NextResponse.json(
      {
        pact: created.publicView,
        ownerToken: created.ownerToken,
      },
      { status: 201, headers: PACT_CORS_HEADERS },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create pact.";
    return NextResponse.json({ error: message }, { status: 500, headers: PACT_CORS_HEADERS });
  }
}
