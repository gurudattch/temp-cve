import { NextRequest, NextResponse } from "next/server";
import { fetchCveById } from "@/lib/cve/nvd";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ cveId: string }> }
) {
  const { cveId } = await params;
  if (!cveId) {
    return NextResponse.json({ error: "Missing CVE id" }, { status: 400 });
  }
  try {
    const cve = await fetchCveById(cveId.toUpperCase());
    if (!cve) {
      return NextResponse.json({ error: "CVE not found" }, { status: 404 });
    }
    return NextResponse.json(cve);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 502 }
    );
  }
}
