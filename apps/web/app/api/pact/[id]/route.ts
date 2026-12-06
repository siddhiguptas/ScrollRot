import { NextResponse } from "next/server";
import { PACT_CORS_HEADERS, getPublicPact, isValidPactId } from "../../../../lib/pactStore";

export const runtime = "nodejs";

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PACT_CORS_HEADERS });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isValidPactId(id)) {
    return NextResponse.json(
      { error: "Invalid Pact ID." },
      { status: 400, headers: PACT_CORS_HEADERS },
    );
  }

  const pact = await getPublicPact(id);
  if (!pact) {
    return NextResponse.json(
      { error: "Pact not found or already expired (24h TTL)." },
      { status: 404, headers: PACT_CORS_HEADERS },
    );
  }

  return NextResponse.json({ pact }, { status: 200, headers: PACT_CORS_HEADERS });
}
