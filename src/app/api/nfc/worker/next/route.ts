import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { CLAIM_TIMEOUT_MS, MAX_ATTEMPTS, workerAuthorized } from "@/lib/nfc-render";

export const dynamic = "force-dynamic";

/** Le worker de l'atelier réclame le prochain rendu à faire (file FIFO ; reprise des rendus abandonnés). */
export async function POST(request: Request) {
  if (!workerAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const stale = new Date(Date.now() - CLAIM_TIMEOUT_MS);

  // réclamation atomique : une seule ligne passe de pending/abandonné à working
  const claimed = await db.$queryRaw<{ hash: string; params: unknown }[]>`
    UPDATE nfc_renders SET status = 'working', claimed_at = NOW(), attempts = attempts + 1, updated_at = NOW()
    WHERE id = (
      SELECT id FROM nfc_renders
      WHERE (status = 'pending' OR (status = 'working' AND claimed_at < ${stale}))
        AND attempts < ${MAX_ATTEMPTS}
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING hash, params`;
  if (claimed.length === 0) return NextResponse.json({ job: null });
  return NextResponse.json({ job: { hash: claimed[0].hash, params: claimed[0].params } });
}
