import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { MAX_ATTEMPTS, workerAuthorized } from "@/lib/nfc-render";

export const dynamic = "force-dynamic";

const schema = z.object({ hash: z.string().regex(/^[0-9a-f]{40}$/), error: z.string().max(300) });

export async function POST(request: Request) {
  if (!workerAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const cur = await db.nfcRender.findUnique({ where: { hash: parsed.data.hash }, select: { attempts: true } });
  await db.nfcRender.updateMany({
    where: { hash: parsed.data.hash },
    data: { status: (cur?.attempts ?? 0) >= MAX_ATTEMPTS ? "failed" : "pending", error: parsed.data.error },
  });
  return NextResponse.json({ ok: true });
}
