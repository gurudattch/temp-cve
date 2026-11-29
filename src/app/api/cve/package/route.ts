import { NextRequest, NextResponse } from "next/server";
import { fetchCvesForPackage } from "@/lib/cve/nvd";
import { Stack } from "@/lib/cve/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const name = searchParams.get("name")?.trim();
  const version = searchParams.get("version")?.trim();
  const stack = (searchParams.get("stack")?.trim() || "python") as Stack;

  if (!name || !version) {
    return NextResponse.json(
      { error: "Both `name` and `version` query params are required." },
      { status: 400 }
    );
  }

  try {
    const { cves, total, cached } = await fetchCvesForPackage({
      name,
      version,
      stack,
    });
    return NextResponse.json({ name, version, cves, total, cached });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 502 }
    );
  }
}
