import { NextResponse } from "next/server";
import {
  PACT_CORS_HEADERS,
  checkRateLimit,
  extractClientIp,
  isValidPactId,
  joinGroupPact,
  updateGroupMemberStatus,
} from "../../../../../lib/pactStore";
import { getWebFeatureFlags } from "../../../../../lib/featureFlags";

export const runtime = "nodejs";

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PACT_CORS_HEADERS });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!getWebFeatureFlags().groupPacts) {
    return NextResponse.json(
      { error: "Group Pacts are disabled via feature flag." },
      { status: 403, headers: PACT_CORS_HEADERS },
    );
  }

  const { id } = await context.params;
  if (!isValidPactId(id)) {
    return NextResponse.json(
      { error: "Invalid Pact ID." },
      { status: 400, headers: PACT_CORS_HEADERS },
    );
  }

  const ip = extractClientIp(request);
  const rate = await checkRateLimit(`group:${ip}:${id}`, 40, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: PACT_CORS_HEADERS },
    );
  }

  try {
    const body = (await request.json()) as {
      action?: string;
      displayName?: string;
      memberId?: string;
      memberToken?: string;
      status?: string;
    };

    if (body?.action === "status" && body.memberId && body.memberToken) {
      if (body.status !== "broken" && body.status !== "forfeited") {
        return NextResponse.json(
          { error: "Invalid member status." },
          { status: 400, headers: PACT_CORS_HEADERS },
        );
      }
      const updated = await updateGroupMemberStatus(
        id,
        body.memberId,
        body.memberToken,
        body.status,
      );
      if (!updated.ok) {
        return NextResponse.json(
          { error: updated.error },
          { status: updated.status, headers: PACT_CORS_HEADERS },
        );
      }
      return NextResponse.json(
        { pact: updated.publicView },
        { status: 200, headers: PACT_CORS_HEADERS },
      );
    }

    const joined = await joinGroupPact(
      id,
      typeof body?.displayName === "string" ? body.displayName : "Friend",
    );
    if (!joined.ok) {
      return NextResponse.json(
        { error: joined.error },
        { status: joined.status, headers: PACT_CORS_HEADERS },
      );
    }

    return NextResponse.json(
      {
        pact: joined.publicView,
        memberId: joined.memberId,
        memberToken: joined.memberToken,
      },
      { status: 201, headers: PACT_CORS_HEADERS },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not join group pact.";
    return NextResponse.json({ error: message }, { status: 500, headers: PACT_CORS_HEADERS });
  }
}
