import { NextResponse } from "next/server";

import { capabilities } from "@/lib/env";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json(capabilities());
}
