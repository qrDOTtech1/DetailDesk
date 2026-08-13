import { requirePlatformAdmin } from "@/lib/auth";
import { normalizeBotUrl } from "../botUrl";

// Interrupteur de la COMPLETION sur MSF (Steven 13/08).
//
// A QUOI CA SERT. Le TP d'une jambe seule ne peut structurellement jamais
// se declencher tant que la completion est active : les deux cotes du
// carnet sommant a ~1.01, la completion part des que l'autre cote passe
// sous 0.70 (combine 1.05), c'est-a-dire quand NOTRE jambe ne vaut encore
// que ~0.31 -- tres loin des 0.525 qu'exige le TP. Notre jambe qui monte
// de X EST l'autre cote qui baisse de X : meme evenement vu des deux
// cotes, et la completion franchit son seuil en premier, toujours.
// Mesure en direct sur la fenetre XRP 10:40-10:45 ET : completion 12
// secondes apres le fill. Eteindre la completion est donc le seul moyen
// d'observer ce que le TP rapporte vraiment.
//
// OFF : la jambe seule est conservee et geree par le TP / l'abandon / le
// cutoff, exactement comme si aucune seconde jambe n'etait disponible.
export async function POST(req: Request) {
  await requirePlatformAdmin();
  const rawBase = process.env.MMTRADE_API_URL;
  const token = process.env.MMTRADE_API_TOKEN;
  if (!rawBase || !token)
    return Response.json({ error: "MMTRADE_API_URL / MMTRADE_API_TOKEN non configures" }, { status: 503 });
  const base = normalizeBotUrl(rawBase);
  const body = await req.text();
  const res = await fetch(`${base}/api/msf/completion-toggle`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body,
    cache: "no-store",
  });
  if (!res.ok) return Response.json({ error: `bot ${res.status}` }, { status: 502 });
  return Response.json(await res.json());
}
