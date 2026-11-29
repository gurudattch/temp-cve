import { NextRequest, NextResponse } from "next/server";
import { parseDependencyFile } from "@/lib/cve/parser";
import { Stack } from "@/lib/cve/types";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get("file") as File | null;
  const stackParam = (form.get("stack") as string | null) as Stack | null;

  if (!file) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (file.size > 1024 * 1024) {
    return NextResponse.json(
      { error: "File too large (max 1MB)" },
      { status: 400 }
    );
  }
  const text = await file.text();
  const result = parseDependencyFile(text, file.name, stackParam || undefined);
  return NextResponse.json({
    filename: file.name,
    size: file.size,
    ...result,
  });
}
