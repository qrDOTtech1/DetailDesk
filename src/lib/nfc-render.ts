import "server-only";
import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { toEngineSettings, type NfcConfig } from "@/lib/nfc-catalog";

export const VUES = ["trois_quarts", "face", "dessus"] as const;
export type Vue = (typeof VUES)[number];
export const VUE_COLUMN = {
  trois_quarts: "photoTroisQuarts", face: "photoFace", dessus: "photoDessus",
} as const;

/** Un rendu « working » depuis plus longtemps que ça est rendu à la file (worker arrêté en cours de route). */
export const CLAIM_TIMEOUT_MS = 3 * 60_000;
export const MAX_ATTEMPTS = 3;
/** Garde-fou : au-delà, on ne met plus de demandes publiques en file (le worker est probablement éteint). */
export const MAX_PENDING = 60;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

/** Empreinte (HMAC) de tout ce qui influence le rendu : non devinable, identique pour deux configs identiques. */
export function renderHash(params: Record<string, unknown>): string {
  const { _config, ...p } = params as Record<string, unknown>;
  void _config;
  return createHmac("sha256", secret()).update(JSON.stringify(p)).digest("hex").slice(0, 40);
}

/** Met une config en file de rendu (idempotent). Renvoie l'empreinte et l'état courant. */
export async function enqueueRender(cfg: NfcConfig, opts: { limitPending?: boolean } = {}) {
  const params = toEngineSettings(cfg);
  const hash = renderHash(params);
  const existing = await db.nfcRender.findUnique({ where: { hash }, select: { status: true, attempts: true } });
  if (existing) {
    if (existing.status === "failed" && existing.attempts < MAX_ATTEMPTS) {
      await db.nfcRender.update({ where: { hash }, data: { status: "pending", error: null } });
      return { hash, status: "pending" as const };
    }
    return { hash, status: existing.status };
  }
  if (opts.limitPending) {
    const pending = await db.nfcRender.count({ where: { status: { in: ["pending", "working"] } } });
    if (pending >= MAX_PENDING) return { hash, status: "busy" as const };
  }
  await db.nfcRender.create({ data: { hash, params: params as object } });
  return { hash, status: "pending" as const };
}

export function workerAuthorized(request: Request): boolean {
  const key = process.env.RENDER_WORKER_KEY;
  if (!key || key.length < 16) return false;
  const got = request.headers.get("authorization") ?? "";
  // comparaison à temps constant
  const expected = `Bearer ${key}`;
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
