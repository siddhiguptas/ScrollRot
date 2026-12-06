import { NextResponse } from "next/server";
import type { PactEventRequest } from "@scrollrot/shared";
import {
  PACT_CORS_HEADERS,
  applyPactEvent,
  checkRateLimit,
  extractClientIp,
  isValidPactId,
} from "../../../../../lib/pactStore";

export const runtime = "nodejs";

const EVENT_LIMIT_PER_HOUR = 180;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PACT_CORS_HEADERS });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isValidPactId(id)) {
    return NextResponse.json(
      { error: "Invalid Pact ID." },
      { status: 400, headers: PACT_CORS_HEADERS },
    );
  }

  const ip = extractClientIp(request);
  const rate = await checkRateLimit(`event:${ip}:${id}`, EVENT_LIMIT_PER_HOUR, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many pact updates. Slow down." },
      { status: 429, headers: PACT_CORS_HEADERS },
    );
  }

  try {
    const body = (await request.json()) as Partial<PactEventRequest>;
    if (!body || typeof body.ownerToken !== "string" || typeof body.event !== "string") {
      return NextResponse.json(
        { error: "Missing ownerToken or event." },
        { status: 400, headers: PACT_CORS_HEADERS },
      );
    }

    const result = await applyPactEvent(id, body.ownerToken, body.event, {
      ...(typeof body.site === "string" ? { site: body.site } : {}),
      ...(typeof body.excuse === "string" ? { excuse: body.excuse } : {}),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: PACT_CORS_HEADERS },
      );
    }

    return NextResponse.json(
      {
        pact: result.publicView,
        webhookDispatched: result.webhookDispatched,
      },
      { status: 200, headers: PACT_CORS_HEADERS },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update pact.";
    return NextResponse.json({ error: message }, { status: 500, headers: PACT_CORS_HEADERS });
  }
}
