"use client";
import * as React from "react";
import { Button, Input, Label, Select } from "@/components/ui";
import { NfcPreview } from "@/components/nfc-preview";
import {
  FORMATS, FORMES, MODELES, PASTILLES, PICTOS, POLICES, applyModele, couleurs, defaultConfig, dims, layoutFor, legibilite,
  type NfcConfig, type PoliceStyle,
} from "@/lib/nfc-catalog";

type Vue = "trois_quarts" | "face" | "dessus";
const VUE_LABEL: Record<Vue, string> = { trois_quarts: "Trois quarts", face: "En main", dessus: "Dessus" };

/** Vrai si le design est celui du modèle tel que photographié dans la bibliothèque (pas de rendu à demander). */
function isLibraryDesign(cfg: NfcConfig) {
  const d = defaultConfig(cfg.objet, cfg.modele);
  return d.nom === cfg.nom && d.ligne2 === cfg.ligne2 && d.ligne3 === cfg.ligne3 && d.picto === cfg.picto
    && d.police === cfg.police && d.forme === cfg.forme && d.format === cfg.format && d.pastille === cfg.pastille
    && !cfg.qr;
}

type RenderState = { status: "idle" | "library" | "waiting" | "done" | "unavailable"; hash?: string };

/** Demande le rendu photo du moteur SHW 3DLAB pour la configuration (anti-rebond) et attend le worker de l'atelier. */
function useEngineRender(cfg: NfcConfig, enabled: boolean): RenderState {
  const [state, setState] = React.useState<RenderState>({ status: "idle" });
  const key = JSON.stringify(cfg);
  React.useEffect(() => {
    if (!enabled) { setState({ status: "idle" }); return; }
    if (isLibraryDesign(cfg)) { setState({ status: "library" }); return; }
    let cancelled = false;
    setState({ status: "waiting" });
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/nfc/render", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: key,
        });
        const j = await r.json();
        if (cancelled) return;
        if (!r.ok || j.status === "busy" || j.status === "failed") { setState({ status: "unavailable" }); return; }
        if (j.status === "done") { setState({ status: "done", hash: j.hash }); return; }
        const deadline = Date.now() + 150_000;
        const poll = async () => {
          if (cancelled) return;
          try {
            const s = await (await fetch(`/api/nfc/render/${j.hash}`, { cache: "no-store" })).json();
            if (cancelled) return;
            if (s.status === "done") { setState({ status: "done", hash: j.hash }); return; }
            if (s.status === "failed") { setState({ status: "unavailable" }); return; }
          } catch { /* réseau : on réessaie */ }
          if (Date.now() > deadline) { setState({ status: "unavailable" }); return; }
          setTimeout(poll, 2500);
        };
        poll();
      } catch { if (!cancelled) setState({ status: "unavailable" }); }
    }, 1100);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state;
}

/** Photo « boutique » produite par le moteur de rendu de 3DLAB (lancer de rayons, relief et ombres réels). */
function EnginePhoto({ cfg, valid }: { cfg: NfcConfig; valid: boolean }) {
  const [vue, setVue] = React.useState<Vue>("trois_quarts");
  const render = useEngineRender(cfg, valid);
  const live = render.status === "done" && render.hash;
  const libVue = vue === "dessus" ? "trois_quarts" : vue;
  const src = live
    ? `/api/nfc/render/${render.hash}/${vue}`
    : `/nfc-photos/${cfg.objet}-${cfg.modele}${cfg.inverse ? "-inv" : ""}-${libVue}.jpg`;
  const vues: Vue[] = live ? ["trois_quarts", "face", "dessus"] : ["trois_quarts", "face"];
  return (
    <div>
      <div className="relative overflow-hidden rounded-md border bg-[#efece6]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={src} src={src} alt={`Rendu ${VUE_LABEL[vue]} — ${MODELES[cfg.modele].nom}`}
          className={`aspect-[4/3] w-full object-cover transition-opacity ${render.status === "waiting" ? "opacity-60" : ""}`} />
        <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
          {live ? "Rendu exact de ta configuration" : render.status === "waiting" ? "Exemple du modèle · ton rendu arrive…"
            : "Exemple du modèle"}
        </span>
        {render.status === "waiting" && (
          <span className="absolute bottom-2 left-2 right-2 rounded bg-black/70 px-2 py-1 text-center text-[10px] text-white">
            Le moteur SHW 3DLAB calcule la photo de ta carte (quelques secondes)…
          </span>
        )}
      </div>
      <div className="mt-2 flex gap-1">
        {vues.map((v) => (
          <Button key={v} type="button" size="sm" variant={vue === v ? "default" : "outline"} onClick={() => setVue(v)}>
            {VUE_LABEL[v]}
          </Button>
        ))}
      </div>
      {render.status === "unavailable" && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Le rendu photo en direct est momentanément indisponible : l&apos;aperçu rapide ci-dessous reste exact pour ton texte,
          et l&apos;atelier te fournira la photo de ta commande.
        </p>
      )}
    </div>
  );
}

/** Configurateur de carte / porte-clé NFC : réglages du moteur SHW 3DLAB + aperçu qui se met à jour en direct. */
export function NfcConfigurator({ value, onChange }: { value: NfcConfig; onChange: (c: NfcConfig) => void }) {
  const [face, setFace] = React.useState<"recto" | "verso">("recto");
  const set = <K extends keyof NfcConfig>(k: K, v: NfcConfig[K]) => onChange({ ...value, [k]: v });
  const problems = legibilite(value);
  const L = layoutFor(value);
  const { w, h } = dims(value);
  const { fond, accent } = couleurs(value);
  const isCarte = value.objet === "carte";

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]" id="configurateur">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Modèle (métier)</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries(MODELES).map(([k, m]) => (
              <button key={k} type="button" onClick={() => onChange(applyModele(value, k))}
                className={`rounded-md border p-2 text-left text-xs transition-colors hover:bg-accent ${value.modele === k ? "border-primary ring-1 ring-primary" : ""}`}>
                <span className="mb-1 flex gap-1">
                  <span className="h-3 w-3 rounded-full border" style={{ background: m.couleurs[0][1] }} />
                  <span className="h-3 w-3 rounded-full border" style={{ background: m.couleurs[1][1] }} />
                </span>
                <span className="font-medium">{m.nom}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{MODELES[value.modele].idee}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Nom (gros texte)</Label>
            <Input value={value.nom} maxLength={40} onChange={(e) => set("nom", e.target.value)} />
            <p className={`text-xs ${L.nom.ok ? "text-muted-foreground" : "text-destructive"}`}>
              Capitales ≈ {L.nom.cap.toFixed(1)} mm (mini {L.nom.min} mm pour rester net à l&apos;impression)
            </p>
          </div>
          {isCarte ? (
            <>
              <div className="space-y-1.5">
                <Label>Ligne 2 (métier, titre…)</Label>
                <Input value={value.ligne2} maxLength={48} onChange={(e) => set("ligne2", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Ligne 3 (téléphone, site…)</Label>
                <Input value={value.ligne3} maxLength={48} onChange={(e) => set("ligne3", e.target.value)} />
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Sur un porte-clé, le moteur imprime le nom{MODELES[value.modele].texteVerso ? " au verso (logo seul au recto)" : ""} ; le téléphone et le site passent par la puce NFC.
            </p>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Lien ouvert au contact du téléphone (puce NFC)</Label>
            <Input type="url" value={value.lien} maxLength={300} placeholder="https://…"
              onChange={(e) => set("lien", e.target.value)} />
            <p className="text-xs text-muted-foreground">Site, fiche Google, Instagram, vCard… encodé dans la puce.</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Pictogramme</Label>
            <Select value={value.picto} onChange={(e) => set("picto", e.target.value)}>
              {Object.entries(PICTOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Police</Label>
            <Select value={value.police} onChange={(e) => set("police", e.target.value as PoliceStyle)}>
              {Object.entries(POLICES).map(([k, p]) => <option key={k} value={k}>{p.nom}</option>)}
            </Select>
          </div>
          {isCarte ? (
            <div className="space-y-1.5">
              <Label>Format de carte</Label>
              <Select value={value.format} onChange={(e) => set("format", e.target.value)}>
                {Object.entries(FORMATS).map(([k, f]) => <option key={k} value={k}>{f.nom}</option>)}
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Forme du porte-clé</Label>
              <Select value={value.forme} onChange={(e) => set("forme", e.target.value)}>
                {Object.entries(FORMES).map(([k, f]) => <option key={k} value={k}>{f.nom}</option>)}
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Puce NFC (pastille noyée)</Label>
            <Select value={value.pastille} onChange={(e) => set("pastille", e.target.value)}>
              {Object.entries(PASTILLES).map(([k, p]) => <option key={k} value={k}>{p.nom}</option>)}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={() => set("inverse", !value.inverse)}>
            Inverser les couleurs
          </Button>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-4 w-4 rounded-full border" style={{ background: fond[1] }} />{fond[0]}
            <span className="h-4 w-4 rounded-full border" style={{ background: accent[1] }} />{accent[0]}
          </span>
          {isCarte && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={value.qr} onChange={(e) => set("qr", e.target.checked)} />
              QR code au verso
            </label>
          )}
        </div>

        {problems.length > 0 && (
          <ul className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
            {problems.map((p) => <li key={p}>⚠ {p}</li>)}
          </ul>
        )}
      </div>

      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-lg border bg-muted/40 p-3">
          <EnginePhoto cfg={value} valid={problems.length === 0} />
          <p className="mt-2 text-[11px] text-muted-foreground">
            Photo produite par le moteur de rendu de SHW 3DLAB, à partir du modèle 3D réel (puce noyée, pause d&apos;impression NFC).
          </p>
        </div>
        <div className="rounded-lg border bg-muted/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium">Aperçu rapide (texte en direct)</span>
            <div className="flex gap-1">
              {(["recto", "verso"] as const).map((f) => (
                <Button key={f} type="button" size="sm" variant={face === f ? "default" : "outline"} onClick={() => setFace(f)}>
                  {f === "recto" ? "Recto" : "Verso"}
                </Button>
              ))}
            </div>
          </div>
          <NfcPreview cfg={value} face={face} />
          <p className="mt-1 text-right text-[11px] text-muted-foreground">{w.toFixed(0)} × {h.toFixed(0)} mm</p>
        </div>
      </div>
    </div>
  );
}
