import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!/^[0-9a-f]{40}$/.test(hash)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const r = await db.nfcRender.findUnique({ where: { hash }, select: { status: true, attempts: true } });
  if (!r) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ status: r.status === "failed" && r.attempts >= 3 ? "failed" : r.status });
}
