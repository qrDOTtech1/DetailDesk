import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { nfcConfigSchema, legibilite } from "@/lib/nfc-catalog";
import { enqueueRender } from "@/lib/nfc-render";
import { rateLimit } from "@/lib/rate-limit";

/** Demande publique d'un rendu photo (moteur SHW 3DLAB) pour une configuration NFC. */
export async function POST(request: Request) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`nfc-render:${ip}`, 30, 3600_000)) {
    return NextResponse.json({ error: "Trop de demandes, réessaie plus tard." }, { status: 429 });
  }
  const parsed = nfcConfigSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  if (legibilite(parsed.data).length > 0) return NextResponse.json({ error: "Configuration illisible" }, { status: 400 });

  const r = await enqueueRender(parsed.data, { limitPending: true });
  return NextResponse.json(r);
}
