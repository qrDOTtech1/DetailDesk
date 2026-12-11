import { z } from "zod";
import NOMS_CLES from "@/lib/nfc-noms-cles.json";
import EXEMPLES from "@/lib/nfc-exemples.json"; // identités d'exemple EXACTES du moteur 3DLAB (cartes_nfc_modeles.py)

/**
 * Catalogue du configurateur NFC — calqué sur le moteur SHW 3DLAB
 * (ATELIER-3D/atelier/produits/cartes_nfc.py + cartes_nfc_modeles.py).
 * Les clés (objet, forme, format, modèle, pictos, nfc_*) sont celles du moteur :
 * `toEngineSettings()` produit des réglages que 3DLAB peut relire tels quels.
 */

export type NfcObjet = "carte" | "porte_cle";

/** Règles de lisibilité du moteur (mm) : jamais en dessous. */
export const RULES = {
  CAP_NOM_MIN: 5.0,   // capitales du nom
  CAP_MIN: 3.6,       // lignes secondaires
  ICONE_MIN: 16.0,    // symbole « sans contact »
} as const;

export const FORMATS: Record<string, { nom: string; w: number; h: number; r: number }> = {
  eu: { nom: "Europe 85 × 55", w: 85, h: 55, r: 3 },
  cb: { nom: "Carte bancaire 85,6 × 54", w: 85.6, h: 53.98, r: 3.18 },
  us: { nom: "US 89 × 51", w: 88.9, h: 50.8, r: 3 },
  jp: { nom: "Japon 91 × 55", w: 91, h: 55, r: 3 },
  carre: { nom: "Carrée 65 × 65", w: 65, h: 65, r: 4 },
  mini: { nom: "Mini 70 × 28", w: 70, h: 28, r: 3 },
};

export const FORMES: Record<string, { nom: string; w: number; h: number; anneau: "gauche" | "haut"; trou: boolean }> = {
  capsule: { nom: "Capsule", w: 66, h: 34, anneau: "gauche", trou: false },
  rectangle: { nom: "Rectangle arrondi", w: 62, h: 36, anneau: "gauche", trou: false },
  cercle: { nom: "Cercle", w: 40, h: 40, anneau: "haut", trou: false },
  ovale: { nom: "Ovale", w: 64, h: 40, anneau: "gauche", trou: false },
  hexagone: { nom: "Hexagone", w: 46, h: 40, anneau: "haut", trou: false },
  bouclier: { nom: "Écusson", w: 42, h: 50, anneau: "haut", trou: false },
  goutte: { nom: "Goutte", w: 38, h: 56, anneau: "haut", trou: true },
  etiquette: { nom: "Étiquette", w: 66, h: 36, anneau: "gauche", trou: true },
  medaille: { nom: "Médaille festonnée", w: 44, h: 44, anneau: "haut", trou: false },
};

export const PASTILLES: Record<string, { nom: string; forme: "rond" | "carre"; taille: number; epaisseur: number }> = {
  rond25: { nom: "Ronde Ø25 (NTAG213/215, la plus courante)", forme: "rond", taille: 25, epaisseur: 0.35 },
  rond30: { nom: "Ronde Ø30", forme: "rond", taille: 30, epaisseur: 0.3 },
  rond20: { nom: "Ronde Ø20", forme: "rond", taille: 20, epaisseur: 0.35 },
  rond12: { nom: "Ronde Ø12 (anti-métal)", forme: "rond", taille: 12, epaisseur: 0.6 },
  carre25: { nom: "Carrée 25 × 25", forme: "carre", taille: 25, epaisseur: 0.35 },
};

export const PICTOS: Record<string, string> = {
  aucun: "Aucun", monogramme: "Monogramme (initiales)", balance: "Balance", maison: "Maison", garage: "Clé / garage",
  ciseaux: "Ciseaux", toque: "Toque", casque: "Casque chantier", coeur_pouls: "Cœur-pouls",
  appareil_photo: "Appareil photo", haltere: "Haltère", puce: "Puce", fleur: "Fleur", equerre: "Équerre",
  sac: "Sac", marteau: "Marteau", couverts: "Couverts", feuille: "Feuille",
};

export type PoliceStyle = "serif" | "sans" | "condense" | "script";
export const POLICES: Record<PoliceStyle, { css: string; largeur: number; nom: string }> = {
  serif: { css: "Georgia, 'Times New Roman', serif", largeur: 0.52, nom: "Serif élégant" },
  sans: { css: "'Segoe UI', Arial, sans-serif", largeur: 0.52, nom: "Sans moderne" },
  condense: { css: "Impact, 'Arial Narrow', sans-serif", largeur: 0.42, nom: "Condensée" },
  script: { css: "'Lobster', 'Brush Script MT', cursive", largeur: 0.47, nom: "Manuscrite" },
};

export type Disposition = "logoGauche" | "logoHaut" | "bandeBas" | "echarpe";

export type Modele = {
  nom: string; idee: string;
  couleurs: [[string, string], [string, string]]; // [nom, hex] fond / accent (moteur)
  picto: string; police: PoliceStyle; disposition: Disposition;
  forme: keyof typeof FORMES;
  /** porte-clé : le moteur grave le nom au VERSO (logo seul au recto). */
  texteVerso?: boolean;
  exemple: { nom: string; ligne2: string; ligne3: string };
};

const NOIR: [string, string] = ["Noir", "#1d1d1f"];
const OR: [string, string] = ["Or soie", "#c9a227"];
const BLANC: [string, string] = ["Blanc", "#f4f2ee"];

export const MODELES: Record<string, Modele> = {
  avocat: { nom: "Avocat · Notaire", idee: "Classique : balance, serif, double filet.", couleurs: [NOIR, OR],
    picto: "balance", police: "serif", disposition: "logoHaut", forme: "ovale", texteVerso: true,
    exemple: { nom: "Me Claire Duval", ligne2: "Avocate au Barreau de Lyon", ligne3: "04 78 00 00 00" } },
  immobilier: { nom: "Agent immobilier", idee: "Moderne : bandeau couleur, maison.", couleurs: [BLANC, ["Bleu nuit", "#1f2a44"]],
    picto: "maison", police: "sans", disposition: "bandeBas", forme: "rectangle",
    exemple: { nom: "Julien Morel", ligne2: "Conseiller immobilier", ligne3: "06 00 00 00 00" } },
  mecanique: { nom: "Garage · Mécanicien", idee: "Industriel : clé, police compacte.", couleurs: [["Gris anthracite", "#3a3d42"], ["Orange", "#f26b1d"]],
    picto: "garage", police: "condense", disposition: "logoGauche", forme: "hexagone", texteVerso: true,
    exemple: { nom: "Garage Lefèvre", ligne2: "Mécanique auto", ligne3: "05 00 00 00 00" } },
  coiffure: { nom: "Coiffeur · Barbier · Beauté", idee: "Élégant : ciseaux, Art déco.", couleurs: [NOIR, OR],
    picto: "ciseaux", police: "serif", disposition: "logoHaut", forme: "medaille", texteVerso: true,
    exemple: { nom: "Atelier Léa", ligne2: "Coiffure · Barbier", ligne3: "06 00 00 00 00" } },
  restaurant: { nom: "Restaurant · Chef · Traiteur", idee: "Chaleureux : toque, nom manuscrit.", couleurs: [["Crème", "#efe6d2"], ["Bordeaux", "#6d1f2c"]],
    picto: "toque", police: "script", disposition: "logoGauche", forme: "ovale",
    exemple: { nom: "Chez Marius", ligne2: "Cuisine de saison", ligne3: "04 00 00 00 00" } },
  btp: { nom: "Artisan du bâtiment", idee: "Robuste : écharpe jaune chantier, casque.", couleurs: [NOIR, ["Jaune chantier", "#f5c400"]],
    picto: "casque", police: "condense", disposition: "echarpe", forme: "etiquette",
    exemple: { nom: "Durand Rénovation", ligne2: "Plomberie · Électricité", ligne3: "06 00 00 00 00" } },
  sante: { nom: "Santé · Bien-être", idee: "Doux : cœur-pouls, formes arrondies.", couleurs: [BLANC, ["Vert d'eau", "#4fa89a"]],
    picto: "coeur_pouls", police: "sans", disposition: "logoGauche", forme: "goutte", texteVerso: true,
    exemple: { nom: "Sophie Martin", ligne2: "Kinésithérapeute", ligne3: "06 00 00 00 00" } },
  photo: { nom: "Photographe · Créatif", idee: "Graphique : appareil photo, contraste fort.", couleurs: [NOIR, BLANC],
    picto: "appareil_photo", police: "condense", disposition: "logoGauche", forme: "rectangle",
    exemple: { nom: "Inès Garnier", ligne2: "Photographe", ligne3: "inesgarnier.fr" } },
  coach: { nom: "Coach sportif · Salle", idee: "Dynamique : haltère, police condensée.", couleurs: [NOIR, ["Rouge", "#d7263d"]],
    picto: "haltere", police: "condense", disposition: "bandeBas", forme: "capsule", texteVerso: true,
    exemple: { nom: "Marc Coach", ligne2: "Préparation physique", ligne3: "06 00 00 00 00" } },
  tech: { nom: "Tech · Conseil · Start-up", idee: "Épuré : puce, texte aligné à gauche.", couleurs: [BLANC, ["Bleu", "#1f6feb"]],
    picto: "puce", police: "sans", disposition: "logoGauche", forme: "rectangle",
    exemple: { nom: "Nina Dev", ligne2: "Conseil & dev", ligne3: "nina.dev" } },
  fleuriste: { nom: "Fleuriste · Paysagiste", idee: "Naturel : fleur, vert sauge.", couleurs: [BLANC, ["Vert sauge", "#7d9a6f"]],
    picto: "fleur", police: "serif", disposition: "logoHaut", forme: "goutte", texteVerso: true,
    exemple: { nom: "Fleurs & Jardins", ligne2: "Créations florales", ligne3: "06 00 00 00 00" } },
  architecte: { nom: "Architecte · Décoration", idee: "Minimal : équerre, grande marge.", couleurs: [["Gris béton", "#b8b5ae"], NOIR],
    picto: "equerre", police: "sans", disposition: "logoGauche", forme: "rectangle",
    exemple: { nom: "Studio Arche", ligne2: "Archi d'intérieur", ligne3: "06 00 00 00 00" } },
  commerce: { nom: "Boutique · Commerce", idee: "Accueillant : sac, bandeau, nom centré.", couleurs: [BLANC, ["Corail", "#ff6f61"]],
    picto: "sac", police: "sans", disposition: "bandeBas", forme: "rectangle", texteVerso: true,
    exemple: { nom: "La Petite Boutique", ligne2: "Mode & accessoires", ligne3: "04 00 00 00 00" } },
};

// Textes d'exemple : ceux du moteur (les photos de la bibliothèque sont rendues avec eux)
for (const [k, ex] of Object.entries(EXEMPLES as Record<string, { nom: string; ligne2: string; ligne3: string }>)) {
  if (MODELES[k]) MODELES[k].exemple = ex;
}

/* ───────────── configuration (stockée sur la commande) ───────────── */

export const nfcConfigSchema = z.object({
  objet: z.enum(["carte", "porte_cle"]),
  modele: z.string().refine((k) => k in MODELES, "Modèle inconnu"),
  inverse: z.boolean().default(false), // inverse fond / accent
  nom: z.string().trim().min(1, "Indique le nom à imprimer").max(40),
  ligne2: z.string().trim().max(48).default(""),
  ligne3: z.string().trim().max(48).default(""),
  lien: z.string().trim().max(300).default(""), // URL encodée dans la puce NFC / QR
  picto: z.string().refine((k) => k in PICTOS, "Pictogramme inconnu"),
  format: z.string().refine((k) => k in FORMATS, "Format inconnu").default("eu"),
  forme: z.string().refine((k) => k in FORMES, "Forme inconnue").default("capsule"),
  pastille: z.string().refine((k) => k in PASTILLES, "Pastille inconnue").default("rond25"),
  qr: z.boolean().default(false),
  police: z.enum(["serif", "sans", "condense", "script"]),
});
export type NfcConfig = z.infer<typeof nfcConfigSchema>;

/** Nom d'exemple : court pour un porte-clé (petite surface). Source unique, partagée avec le script de photos 3DLAB. */
export function nomExemple(objet: NfcObjet, modeleKey: string): string {
  return objet === "porte_cle" ? (NOMS_CLES as Record<string, string>)[modeleKey] ?? MODELES[modeleKey].exemple.nom : MODELES[modeleKey].exemple.nom;
}

export function defaultConfig(objet: NfcObjet, modeleKey = "mecanique"): NfcConfig {
  const m = MODELES[modeleKey];
  return {
    objet, modele: modeleKey, inverse: false,
    nom: nomExemple(objet, modeleKey), ligne2: m.exemple.ligne2, ligne3: m.exemple.ligne3,
    lien: "https://detaildesk.pro", picto: m.picto, format: "eu", forme: m.forme as string,
    pastille: "rond25", qr: false, police: m.police,
  };
}

/** Quand on change de modèle : design du modèle, identité conservée (comme le moteur). */
export function applyModele(cfg: NfcConfig, modeleKey: string): NfcConfig {
  const m = MODELES[modeleKey];
  const prev = MODELES[cfg.modele];
  // si le client n'a pas encore saisi son identité (textes d'exemple du modèle précédent), on prend l'exemple du nouveau
  const untouched = cfg.nom === nomExemple(cfg.objet, cfg.modele) && cfg.ligne2 === prev.exemple.ligne2 && cfg.ligne3 === prev.exemple.ligne3;
  return { ...cfg, ...(untouched ? { nom: nomExemple(cfg.objet, modeleKey), ligne2: m.exemple.ligne2, ligne3: m.exemple.ligne3 } : {}),
    modele: modeleKey, inverse: false, picto: m.picto, police: m.police, forme: cfg.objet === "porte_cle" ? (m.forme as string) : cfg.forme };
}

export function couleurs(cfg: NfcConfig) {
  const [a, b] = MODELES[cfg.modele].couleurs;
  const fond = cfg.inverse ? b : a;
  const accent = cfg.inverse ? a : b;
  return { fond, accent };
}

export function dims(cfg: NfcConfig) {
  if (cfg.objet === "carte") { const f = FORMATS[cfg.format]; return { w: f.w, h: f.h, r: f.r }; }
  const f = FORMES[cfg.forme]; return { w: f.w, h: f.h, r: 6 };
}

/* ───────────── lisibilité (règles du moteur) ───────────── */

export type Fit = { size: number; cap: number; min: number; ok: boolean };

/** Plus grande taille de police (mm) qui tient dans `maxW`, bornée par `maxSize`, et capitale obtenue. */
export function fitText(text: string, maxW: number, maxSize: number, min: number, largeur: number, tol = 0.05): Fit {
  const n = Math.max(1, text.length);
  const size = Math.min(maxSize, maxW / (n * largeur));
  const cap = size * 0.72;
  return { size, cap, min, ok: cap >= min - tol };
}

export type Layout = {
  nom: Fit; l2: Fit; l3: Fit;
  textW: number;
};

export function layoutFor(cfg: NfcConfig): Layout {
  const { w, h } = dims(cfg);
  const m = MODELES[cfg.modele];
  const f = POLICES[cfg.police].largeur;
  const hasLogo = cfg.picto !== "aucun";
  let textW: number;
  if (cfg.objet === "porte_cle") {
    const logoLeft = ["capsule", "rectangle", "ovale", "etiquette"].includes(cfg.forme) && m.disposition === "logoGauche" && hasLogo && !m.texteVerso;
    const facteur: Record<string, number> = { hexagone: 0.95, bouclier: 0.9, cercle: 0.9, medaille: 0.9, goutte: 0.85, ovale: 0.9 };
    textW = (w - 5) * (facteur[cfg.forme] ?? 1) - (logoLeft ? 16 : 0);
  } else {
    textW = m.disposition === "logoGauche" && hasLogo ? w - 12 - 16 - 4 : w - 14;
  }
  textW = Math.max(12, textW);
  const maxNom = cfg.objet === "carte" ? 9 : 8;
  return {
    textW,
    nom: fitText(cfg.nom, textW, maxNom, RULES.CAP_NOM_MIN, f),
    l2: fitText(cfg.ligne2, textW, 5.2, RULES.CAP_MIN, f * 0.95, 0.3),
    l3: fitText(cfg.ligne3, textW, 5.2, RULES.CAP_MIN, f * 0.95, 0.3),
  };
}

/** Problèmes de lisibilité : bloquants si une ligne ne peut pas atteindre la capitale mini du moteur. */
export function legibilite(cfg: NfcConfig) {
  const L = layoutFor(cfg);
  const problems: string[] = [];
  if (!L.nom.ok) problems.push(`Le nom est trop long pour rester net (capitales ${L.nom.cap.toFixed(1)} mm < ${RULES.CAP_NOM_MIN} mm). Raccourcis-le.`);
  if (cfg.objet === "carte" && cfg.ligne2 && !L.l2.ok) problems.push(`La ligne 2 est trop longue (capitales ${L.l2.cap.toFixed(1)} mm < ${RULES.CAP_MIN} mm).`);
  if (cfg.objet === "carte" && cfg.ligne3 && !L.l3.ok) problems.push(`La ligne 3 est trop longue (capitales ${L.l3.cap.toFixed(1)} mm < ${RULES.CAP_MIN} mm).`);
  const p = PASTILLES[cfg.pastille];
  const { w, h } = dims(cfg);
  if (p.taille + 6 > Math.min(w, h)) problems.push("La pastille NFC choisie est trop grande pour cette forme : prends une pastille plus petite.");
  return problems;
}

/* ───────────── résumé + export compatible moteur ───────────── */

export function summarize(cfg: NfcConfig): string {
  const m = MODELES[cfg.modele];
  const { fond, accent } = couleurs(cfg);
  const support = cfg.objet === "carte" ? `Carte ${FORMATS[cfg.format].nom}` : `Porte-clé ${FORMES[cfg.forme].nom}`;
  return [
    `${support} — modèle ${m.nom}`, `Nom : ${cfg.nom}`,
    cfg.objet === "carte" && cfg.ligne2 && `Ligne 2 : ${cfg.ligne2}`, cfg.objet === "carte" && cfg.ligne3 && `Ligne 3 : ${cfg.ligne3}`,
    cfg.lien && `Lien NFC : ${cfg.lien}`,
    `Couleurs : ${fond[0]} / ${accent[0]}`, `Pastille : ${PASTILLES[cfg.pastille].nom}`, cfg.qr ? "QR code au verso" : "",
  ].filter(Boolean).join(" · ").slice(0, 500);
}

/** Correspondance police du configurateur → clé de police du moteur 3DLAB. */
export const POLICE_MOTEUR: Record<PoliceStyle, string> = {
  serif: "georgia_gras", sans: "segoe_gras", condense: "impact", script: "lobster",
};

/** Réglages au format du moteur SHW 3DLAB (cartes_nfc.reglages) — prêts à régénérer le modèle imprimable. */
export function toEngineSettings(cfg: NfcConfig) {
  const m = MODELES[cfg.modele];
  const p = PASTILLES[cfg.pastille];
  const { fond, accent } = couleurs(cfg);
  const base: Record<string, unknown> = {
    objet: cfg.objet, modele: cfg.modele,
    nom: cfg.nom, ligne2: cfg.ligne2, ligne3: cfg.ligne3, lien: cfg.lien,
    police: POLICE_MOTEUR[cfg.police], police_style: cfg.police, police_defaut: m.police,
    picto: cfg.picto, picto_defaut: m.picto,
    logo: cfg.picto === "aucun" ? "aucun" : cfg.picto === "monogramme" ? "monogramme" : "picto",
    logo_picto: cfg.picto === "aucun" || cfg.picto === "monogramme" ? "" : cfg.picto,
    nfc_forme: p.forme, nfc_taille: p.taille, nfc_epaisseur: p.epaisseur, nfc_mode: "noyee",
    qr: cfg.qr ? 1 : 0,
    couleurs_filament: { fond: { nom: fond[0], hex: fond[1] }, accent: { nom: accent[0], hex: accent[1] } },
  };
  if (cfg.objet === "carte") {
    const f = FORMATS[cfg.format];
    Object.assign(base, { format: cfg.format, largeur: f.w, hauteur: f.h, coins: f.r });
  } else {
    const f = FORMES[cfg.forme];
    Object.assign(base, { forme: cfg.forme, largeur: f.w, hauteur: f.h, anneau: f.anneau, anneau_type: f.trou ? "trou" : "patte" });
  }
  base["forme_defaut"] = m.forme;
  return base;
}

/** Image d'un produit : celle de l'atelier, sinon la photo moteur 3DLAB pour les produits NFC configurables. */
export function productImage(category: string, imageUrl: string | null): string | null {
  if (imageUrl) return imageUrl;
  if (category === "nfc") return "/nfc-photos/carte-mecanique-trois_quarts.jpg";
  if (category === "keychain") return "/nfc-photos/porte_cle-mecanique-trois_quarts.jpg";
  return null;
}
