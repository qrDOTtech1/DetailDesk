import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { VUES, VUE_COLUMN, type Vue } from "@/lib/nfc-render";

export async function GET(_request: Request, { params }: { params: Promise<{ hash: string; vue: string }> }) {
  const { hash, vue } = await params;
  if (!/^[0-9a-f]{40}$/.test(hash) || !(VUES as readonly string[]).includes(vue)) {
    return new NextResponse("not found", { status: 404 });
  }
  const col = VUE_COLUMN[vue as Vue];
  const r = await db.nfcRender.findUnique({ where: { hash }, select: { status: true, [col]: true } });
  const data = r?.status === "done" ? (r as unknown as Record<string, Uint8Array | null>)[col] : null;
  if (!data) return new NextResponse("not found", { status: 404 });
  return new NextResponse(Buffer.from(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
