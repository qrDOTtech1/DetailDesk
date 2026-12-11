import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { workerAuthorized } from "@/lib/nfc-render";

export const dynamic = "force-dynamic";

const MAX_B64 = 1_500_000; // ~1,1 Mo par image

const schema = z.object({
  hash: z.string().regex(/^[0-9a-f]{40}$/),
  images: z.object({
    trois_quarts: z.string().max(MAX_B64), face: z.string().max(MAX_B64), dessus: z.string().max(MAX_B64),
  }),
});

function jpeg(b64: string): Buffer | null {
  const b = Buffer.from(b64, "base64");
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 ? b : null; // signature JPEG
}

export async function POST(request: Request) {
  if (!workerAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { hash, images } = parsed.data;
  const tq = jpeg(images.trois_quarts), fa = jpeg(images.face), de = jpeg(images.dessus);
  if (!tq || !fa || !de) return NextResponse.json({ error: "not jpeg" }, { status: 400 });

  const r = await db.nfcRender.updateMany({
    where: { hash },
    data: {
      status: "done", error: null,
      photoTroisQuarts: tq, photoFace: fa, photoDessus: de,
    },
  });
  return NextResponse.json({ ok: r.count === 1 });
}
