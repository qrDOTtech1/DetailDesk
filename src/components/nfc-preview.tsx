import * as React from "react";
import {
  Scale, Home, Wrench, Scissors, ChefHat, HardHat, HeartPulse, Camera, Dumbbell, Cpu, Flower2, Ruler,
  ShoppingBag, Hammer, Utensils, Leaf, Nfc, type LucideIcon,
} from "lucide-react";
import {
  FORMES, MODELES, PASTILLES, POLICES, RULES, couleurs, dims, layoutFor, type NfcConfig,
} from "@/lib/nfc-catalog";

const ICONS: Record<string, LucideIcon> = {
  balance: Scale, maison: Home, garage: Wrench, ciseaux: Scissors, toque: ChefHat, casque: HardHat,
  coeur_pouls: HeartPulse, appareil_photo: Camera, haltere: Dumbbell, puce: Cpu, fleur: Flower2, equerre: Ruler,
  sac: ShoppingBag, marteau: Hammer, couverts: Utensils, feuille: Leaf,
};

function initiales(nom: string) {
  const parts = nom.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Faux QR déterministe (aperçu seulement : le vrai QR est généré par le moteur 3DLAB). */
function QrBlock({ x, y, s, seed, fg }: { x: number; y: number; s: number; seed: string; fg: string }) {
  const n = 21, c = s / n;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const cells: React.ReactNode[] = [];
  const finder = (i: number, j: number) =>
    (i < 7 && j < 7) || (i < 7 && j >= n - 7) || (i >= n - 7 && j < 7);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let on: boolean;
    if (finder(i, j)) {
      const a = i % 14 < 7 ? i % 14 : i - (n - 7), b = j < 7 ? j : j - (n - 7);
      const ii = i < 7 ? i : i - (n - 7);
      on = ii === 0 || ii === 6 || b === 0 || b === 6 || (ii >= 2 && ii <= 4 && b >= 2 && b <= 4);
      void a;
    } else { h = Math.imul(h ^ (i * 31 + j), 16777619); on = ((h >>> 7) & 3) !== 0; }
    if (on) cells.push(<rect key={`${i}-${j}`} x={x + j * c} y={y + i * c} width={c + 0.02} height={c + 0.02} fill={fg} />);
  }
  return <g>{cells}</g>;
}

function Glyph({ cfg, cx, cy, size, color }: { cfg: NfcConfig; cx: number; cy: number; size: number; color: string }) {
  if (cfg.picto === "aucun") return null;
  if (cfg.picto === "monogramme") {
    return (
      <g>
        <circle cx={cx} cy={cy} r={size / 2} fill="none" stroke={color} strokeWidth={0.8} />
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fill={color}
          fontSize={size * 0.46} fontFamily={POLICES[cfg.police].css} fontWeight={700}>{initiales(cfg.nom)}</text>
      </g>
    );
  }
  const Icon = ICONS[cfg.picto];
  if (!Icon) return null;
  return <svg x={cx - size / 2} y={cy - size / 2} width={size} height={size} viewBox="0 0 24 24"><Icon color={color} size={24} strokeWidth={1.6} /></svg>;
}

function shapePath(forme: string, w: number, h: number): { d: string } {
  const x = -w / 2, y = -h / 2;
  switch (forme) {
    case "capsule": return { d: `M${x + h / 2},${y} H${x + w - h / 2} A${h / 2},${h / 2} 0 0 1 ${x + w - h / 2},${y + h} H${x + h / 2} A${h / 2},${h / 2} 0 0 1 ${x + h / 2},${y} Z` };
    case "ovale": case "cercle": case "medaille": return { d: `M${x},0 A${w / 2},${h / 2} 0 1 0 ${x + w},0 A${w / 2},${h / 2} 0 1 0 ${x},0 Z` };
    case "hexagone": return { d: `M${x + w * 0.25},${y} H${x + w * 0.75} L${x + w},0 L${x + w * 0.75},${y + h} H${x + w * 0.25} L${x},0 Z` };
    case "bouclier": return { d: `M${x},${y} H${x + w} V${y + h * 0.55} Q${x + w},${y + h * 0.9} 0,${y + h} Q${x},${y + h * 0.9} ${x},${y + h * 0.55} Z` };
    case "goutte": return { d: `M0,${y} Q${x + w * 0.95},${y + h * 0.45} ${x + w * 0.9},${y + h * 0.7} A${w * 0.4},${w * 0.4} 0 1 1 ${x + w * 0.1},${y + h * 0.7} Q${x + w * 0.05},${y + h * 0.45} 0,${y} Z` };
    case "etiquette": return { d: `M${x + 7},${y} H${x + w - 6} Q${x + w},${y} ${x + w},${y + 6} V${y + h - 6} Q${x + w},${y + h} ${x + w - 6},${y + h} H${x + 7} L${x},${y + h - 7} V${y + 7} Z` };
    default: return { d: `M${x + 6},${y} H${x + w - 6} Q${x + w},${y} ${x + w},${y + 6} V${y + h - 6} Q${x + w},${y + h} ${x + w - 6},${y + h} H${x + 6} Q${x},${y + h} ${x},${y + h - 6} V${y + 6} Q${x},${y} ${x + 6},${y} Z` };
  }
}

export function NfcPreview({ cfg, face = "recto", className }: { cfg: NfcConfig; face?: "recto" | "verso"; className?: string }) {
  const { w, h, r } = dims(cfg);
  const m = MODELES[cfg.modele];
  const { fond, accent } = couleurs(cfg);
  const police = POLICES[cfg.police].css;
  const L = layoutFor(cfg);
  const pad = 8;
  const isKey = cfg.objet === "porte_cle";
  const F = FORMES[cfg.forme];
  const ringLeft = isKey && F.anneau === "gauche";
  const ringTop = isKey && F.anneau === "haut";
  const vbx = -w / 2 - pad - (ringLeft ? 11 : 0), vby = -h / 2 - pad - (ringTop ? 11 : 0);
  const vbw = w + pad * 2 + (ringLeft ? 11 : 0), vbh = h + pad * 2 + (ringTop ? 11 : 0);
  const body = shapePath(isKey ? cfg.forme : "rect", w, h);
  const pas = PASTILLES[cfg.pastille];
  const logoSize = isKey ? (m.texteVerso ? 22 : 16) : m.disposition === "logoHaut" ? 12 : 22;
  const keyLogoLeft = isKey && (cfg.forme === "capsule" || cfg.forme === "rectangle" || cfg.forme === "ovale" || cfg.forme === "etiquette") && m.disposition === "logoGauche";
  const hasLogo = cfg.picto !== "aucun";
  const tc = accent[1];
  const x0 = -w / 2;

  // ── recto : positions
  let nomPos = { x: 0, y: 0, anchor: "middle" as "middle" | "start" };
  let logoPos = { x: 0, y: 0 };
  let band: React.ReactNode = null;
  let l2y = 0, l3y = 0;
  const carteLeft = !isKey && m.disposition === "logoGauche" && hasLogo;

  if (!isKey) {
    if (m.disposition === "logoHaut") {
      logoPos = { x: 0, y: -h / 2 + 11 };
      nomPos = { x: 0, y: -h / 2 + 24, anchor: "middle" };
      l2y = nomPos.y + 7; l3y = l2y + 6;
    } else if (carteLeft) {
      logoPos = { x: x0 + 7 + 13, y: 0 };
      nomPos = { x: x0 + 7 + 26 + 4, y: -6, anchor: "start" };
      l2y = nomPos.y + 8; l3y = l2y + 6.5;
    } else if (m.disposition === "bandeBas") {
      nomPos = { x: x0 + 7, y: -h / 2 + 15, anchor: "start" };
      l2y = nomPos.y + 8;
      band = <rect x={x0} y={h / 2 - 14} width={w} height={14} fill={accent[1]} />;
      logoPos = { x: w / 2 - 14, y: h / 2 - 7 };
      l3y = h / 2 - 7;
    } else { // échârpe / défaut
      nomPos = { x: x0 + 7, y: -h / 2 + 15, anchor: "start" };
      l2y = nomPos.y + 8; l3y = l2y + 6.5;
      logoPos = { x: x0 + 12, y: h / 2 - 11 };
      band = <polygon points={`${w / 2},${h / 2 - 22} ${w / 2},${h / 2} ${w / 2 - 34},${h / 2}`} fill={accent[1]} opacity={0.9} />;
    }
  } else if (m.texteVerso) {
    logoPos = { x: 0, y: 0 };      // le moteur grave le nom au verso : logo seul au recto
    nomPos = { x: 0, y: 0, anchor: "middle" };
  } else {
    if (keyLogoLeft) {
      logoPos = { x: x0 + 14 + (ringLeft ? 2 : 0), y: 0 };
      nomPos = { x: x0 + 14 + 10 + 2, y: -2, anchor: "start" };
      l2y = nomPos.y + 7;
    } else {
      logoPos = { x: 0, y: -h / 2 + (ringTop ? 15 : 11) };
      nomPos = { x: 0, y: logoPos.y + 12, anchor: "middle" };
      l2y = nomPos.y + 6.5;
    }
    l3y = l2y + 5.5;
  }
  const bandText = !isKey && m.disposition === "bandeBas";

  const fillText = (f: { size: number }, y: number, txt: string, weight: number, op = 1, color = tc, anchor = nomPos.anchor, x = nomPos.x) =>
    txt ? <text x={x} y={y} textAnchor={anchor} fill={color} opacity={op} fontSize={f.size} fontFamily={police}
      fontWeight={weight} dominantBaseline="alphabetic">{txt}</text> : null;

  return (
    <svg viewBox={`${vbx} ${vby} ${vbw} ${vbh}`} className={className} role="img"
      aria-label={`Aperçu ${face} de la configuration`} style={{ width: "100%", height: "auto" }}>
      <defs>
        <clipPath id={`clip-${cfg.objet}`}><path d={body.d} /></clipPath>
        <filter id="nfc-shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.4" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* anneau (porte-clé) */}
      {isKey && (
        <path fillRule="evenodd" fill={accent[1]} opacity={0.9}
          d={ringLeft
            ? `M${x0 - 10},-5.5 a5.5,5.5 0 1 0 0.01,0 Z M${x0 - 10},-2.4 a2.4,2.4 0 1 1 -0.01,0 Z`
            : `M0,${-h / 2 - 10.5} m-5.5,0 a5.5,5.5 0 1 0 11,0 a5.5,5.5 0 1 0 -11,0 Z M0,${-h / 2 - 10.5} m-2.4,0 a2.4,2.4 0 1 1 4.8,0 a2.4,2.4 0 1 1 -4.8,0 Z`} />
      )}

      {/* corps */}
      {isKey
        ? <path d={body.d} fill={fond[1]} filter="url(#nfc-shadow)" />
        : <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={r} fill={fond[1]} filter="url(#nfc-shadow)" />}
      {isKey && cfg.forme === "medaille" && (
        <ellipse cx={0} cy={0} rx={w / 2 - 3} ry={h / 2 - 3} fill="none" stroke={accent[1]} strokeWidth={0.5} strokeDasharray="1.2 1.2" opacity={0.8} />
      )}
      {isKey && cfg.forme === "etiquette" && <circle cx={x0 + 6} cy={0} r={2.3} fill="#0000" stroke={accent[1]} strokeWidth={0.5} />}

      <g clipPath={!isKey ? undefined : `url(#clip-${cfg.objet})`}>
        {face === "recto" ? (
          <>
            {band}
            {hasLogo && <Glyph cfg={cfg} cx={logoPos.x} cy={logoPos.y} size={logoSize}
              color={bandText || (m.disposition === "echarpe" && !isKey) ? (bandText ? fond[1] : tc) : tc} />}
            {!(isKey && m.texteVerso) && fillText(L.nom, nomPos.y, cfg.nom, 700)}
            {!isKey && cfg.ligne2 && fillText(L.l2, l2y, cfg.ligne2, 500, 0.9)}
            {!isKey && cfg.ligne3 && (bandText
              ? fillText(L.l3, l3y + L.l3.size * 0.35, cfg.ligne3, 600, 1, fond[1], "start", x0 + 7)
              : fillText(L.l3, l3y, cfg.ligne3, 500, 0.85))}
          </>
        ) : (
          <>
            {/* pastille NFC noyée + symbole « sans contact » (jamais sous 16 mm, règle du moteur) */}
            {(() => {
              const px = isKey ? 0 : w / 2 - pas.taille / 2 - 9;
              const half = pas.taille / 2;
              const ic = Math.min(RULES.ICONE_MIN, pas.taille * 0.9);
              return (
                <g>
                  {pas.forme === "rond"
                    ? <circle cx={px} cy={0} r={half} fill="none" stroke={tc} strokeWidth={0.5} strokeDasharray="1.4 1.1" opacity={0.7} />
                    : <rect x={px - half} y={-half} width={pas.taille} height={pas.taille} rx={2} fill="none" stroke={tc} strokeWidth={0.5} strokeDasharray="1.4 1.1" opacity={0.7} />}
                  {!isKey && (
                    <svg x={px - ic / 2} y={-ic / 2} width={ic} height={ic} viewBox="0 0 24 24">
                      <Nfc color={tc} size={24} strokeWidth={1.5} />
                    </svg>
                  )}
                  {isKey && m.texteVerso && (
                    <text x={px} y={0} textAnchor="middle" dominantBaseline="central" fill={tc} fontSize={Math.min(L.nom.size, 6)}
                      fontFamily={police} fontWeight={700}>{cfg.nom}</text>
                  )}
                </g>
              );
            })()}
            {!isKey && (
              <>
                {cfg.qr
                  ? <QrBlock x={x0 + 8} y={-12} s={24} seed={cfg.lien || cfg.nom} fg={tc} />
                  : <text x={x0 + 8} y={-3} fill={tc} fontSize={4.6} fontFamily={police} fontWeight={700}>Approchez</text>}
                {!cfg.qr && <text x={x0 + 8} y={3.4} fill={tc} fontSize={4.6} fontFamily={police} fontWeight={700}>votre téléphone</text>}
                {cfg.qr && <text x={x0 + 8} y={18} fill={tc} fontSize={3.4} fontFamily={police} opacity={0.85}>ou scannez</text>}
              </>
            )}
          </>
        )}
      </g>
    </svg>
  );
}
