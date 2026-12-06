import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ ok: true, service: "scrollrot-web", ts: Date.now() });
}
