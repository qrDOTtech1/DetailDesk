"use client";
import { useEffect, useMemo, useRef, useState } from "react";

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/8 bg-white/[0.03] p-4 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset] backdrop-blur-sm ${className}`}>
      {children}
    </div>
  );
}

// ── CLASSIFICATION PAR THEME (Steven 10/08, "ligne VERTE pour achat, BLEU
// pour revente, BLANCHE pour MSF") ─────────────────────────────────────────
// Les regles ci-dessous s'appuient UNIQUEMENT sur les tags [MAJUSCULES] que
// le bot pose lui-meme dans chaque ligne (extraits de trader.py, ~115 tags
// distincts) -- aucune heuristique inventee sur le texte libre, qui casserait
// au premier changement de formulation.
type Topic =
  | "msf" | "oracle" | "steven" | "achat" | "vente" | "verrou" | "pnl"
  | "risque" | "blocage" | "marche" | "systeme" | "autre";

// Ordre = priorite de classement : le premier tag trouve gagne. MSF passe
// AVANT achat/vente parce qu'une ligne MAKER-OUVERT-TP est d'abord du MSF.
// ORACLE (Steven 02/09) passe juste apres MSF, AVANT achat/vente/marche :
// une ligne TWAP-ORACLE contient souvent aussi PRIX/ACHAT/VENTE-adjacents
// (ex: "[PRIX][TWAP-ORACLE]") et doit rester categorisee Oracle en premier.
const TAGS: [Topic, string[]][] = [
  ["msf", ["MAKER-OUVERT", "MAKER-OUVERT-TP", "MAKER-OUVERT-CALME", "MAKER-OUVERT-ADAPTE",
           "MAKER-OUVERT-TP-PASSIF", "MAKER-OUVERT-TP-PASSIF-REPLI", "MAKER-OUVERT-TP-RATTRAPE",
           "MAKER-OUVERT-TP-RESIDU", "MAKER-OUVERT-RESIDU", "MAKER-OUVERT-CALM-SL", "PRE-OUVERTURE"]],
  ["oracle", ["TWAP-ORACLE", "TWAP-ORACLE-DIAG", "TWAP-ORACLE-EARLY", "TWAP-ORACLE-EARLY-DIAG",
              "TWAP-ORACLE-TRAIL", "TWAP-ORACLE-CHEAP-TP1", "TWAP-ORACLE-CHEAP-TP2", "TWAP-ORACLE-CHEAP-TP3",
              "TWAP-ORACLE-RESIZE"]],
  // STEVEN ENGINE (Steven 03/09, "rassure moi il le faut !") : meme raison
  // que oracle -- passe AVANT achat/vente pour qu'une ligne STEVEN-DCA (qui
  // est aussi un achat au sens large) reste categorisee Steven en premier.
  ["steven", ["STEVEN-ENGINE", "STEVEN-ENGINE-DIAG", "STEVEN-DCA1", "STEVEN-DCA2", "STEVEN-SL"]],
  ["verrou", ["PAIRE-VERROUILLEE", "PAIRE-NON-VERROUILLEE", "ARB-ATOMIC", "PAIRE-CAP", "PAIRE-IMPOSSIBLE"]],
  ["vente", ["VENTE", "UNWIND", "UNWIND-PARTIEL", "ARB-PARALLEL-UNWIND", "ARB-BYPASS-UNWIND",
             "EXIT", "SPREAD-EXIT", "ZERO-LAG-CUT", "ZERO-JAMBE-NUE", "MIN-VENDABLE",
             "TP", "SL", "PNL-SL", "EMERGENCY", "TRAILING", "RESOLUTION"]],
  ["achat", ["ENTRY", "FILL", "FILL-PARTIEL", "WS-FILL", "ARB", "ARB-PARALLEL", "ARB-DECALE",
             "ARB-STREAM", "ARB-BYPASS", "ARB-BYPASS-FILL", "INSTANT-ARB", "BOTHSIDE",
             "FORCE-PAIR", "HEDGE", "HEDGE-NEAR", "HEDGE-FORCE", "FALLBACK-COMPLETE",
             "NEAR-CERTAIN", "FAV", "UNDERDOG", "COPY", "COPY-AUTO", "RENFORT", "SWING",
             "DN", "MM", "ULTRA", "WHALE", "WHALE-CORRELE", "ORPHAN", "ORPHELINE-BON-MARCHE",
             "JAMBE-NUE-BON-MARCHE", "SEQ", "2-REQUETES"]],
  ["pnl", ["PNL-REEL-ONCHAIN", "PNL-RUNNER", "MARKOUT", "EDGE", "PROBA"]],
  ["risque", ["KILL-SWITCH", "DAILY-STOP", "RISK", "STOP", "EXPO-MAX", "DESEQUILIBRE",
              "ANNULATION-RATEE", "WATCHDOG", "RETRY-425"]],
  ["blocage", ["FIRST-LEG-BLOCKED", "FIRST-LEG-COOLDOWN", "DEAD-MARKET", "PRE-FLIGHT",
               "PREFLIGHT-REEVAL", "PREFLIGHT-OFF", "PRIX-TROP-HAUT", "BOTHSIDE-SEQ",
               "REJECT", "PROBA-REJET", "MOM-SKIP", "HEDGE-SKIP", "COOLDOWN",
               "PARALLEL-COOLDOWN", "ARB-BYPASS-SKIP", "ARB-BYPASS-COOLDOWN",
               "ARB-BYPASS-FAIL", "OSC-WAIT", "RL-HOLD"]],
  ["marche", ["MARCHE", "PRIX", "SPREAD", "MOMENTUM", "SIZING", "REVERSAL", "REVERSAL-CALIB"]],
  ["systeme", ["WS-USER", "RL", "CONFIG", "LOG", "AI-COPILOT", "RECONCILIATION",
               "RECONCILIATION-GLOBALE", "COLLECTE", "CHRONO", "CHRONO-MSF",
               "CHRONO-MSF-SORTIE", "FIX", "PAPER", "REEL", "FAST-EXIT"]],
];

const TAG_TO_TOPIC = new Map<string, Topic>();
for (const [topic, tags] of TAGS) {
  for (const t of tags) if (!TAG_TO_TOPIC.has(t)) TAG_TO_TOPIC.set(t, topic);
}

const TAG_RE = /\[([A-ZÉÈÀ0-9][A-ZÉÈÀ0-9-]*)\]/g;

function classify(line: string): { topic: Topic; erreur: boolean; warn: boolean } {
  const erreur = /💥|❌|🚫|🛑|⛔ \[KILL/.test(line) || /erreur|exception|traceback/i.test(line);
  const warn = /⚠️/.test(line);
  let topic: Topic = "autre";
  let bestRank = Infinity;
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TAG_RE.exec(line)) !== null) {
    const t = TAG_TO_TOPIC.get(m[1]);
    if (!t) continue;
    const rank = TAGS.findIndex(([k]) => k === t);
    if (rank < bestRank) { bestRank = rank; topic = t; }
  }
  // Lignes sans tag [MAJUSCULES] mais structurantes (verifie sur 960k lignes
  // reelles : sans cette regle elles tombaient dans "autre").
  if (topic === "autre" && /💓 vivant|DEMARRAGE MULTI-MARCHE|ARRET MANUEL|^=+$/.test(line)) {
    topic = "systeme";
  }
  return { topic, erreur, warn };
}

const TOPIC_META: Record<Topic, { label: string; text: string; bar: string; dot: string }> = {
  msf:     { label: "MSF",        text: "text-zinc-100", bar: "border-l-zinc-200",   dot: "bg-zinc-200" },
  oracle:  { label: "Oracle",     text: "text-fuchsia-400", bar: "border-l-fuchsia-500", dot: "bg-fuchsia-500" },
  steven:  { label: "Steven Engine", text: "text-orange-400", bar: "border-l-orange-500", dot: "bg-orange-500" },
  achat:   { label: "Achat",      text: "text-emerald-400", bar: "border-l-emerald-500", dot: "bg-emerald-500" },
  vente:   { label: "Revente",    text: "text-sky-400",  bar: "border-l-sky-500",    dot: "bg-sky-500" },
  verrou:  { label: "Verrou",     text: "text-amber-300", bar: "border-l-amber-400",  dot: "bg-amber-400" },
  pnl:     { label: "PnL",        text: "text-violet-300", bar: "border-l-violet-400", dot: "bg-violet-400" },
  risque:  { label: "Risque",     text: "text-red-400",  bar: "border-l-red-500",    dot: "bg-red-500" },
  blocage: { label: "Blocages",   text: "text-zinc-500", bar: "border-l-zinc-700",   dot: "bg-zinc-600" },
  marche:  { label: "Marche",     text: "text-teal-500/80", bar: "border-l-teal-700", dot: "bg-teal-600" },
  systeme: { label: "Systeme",    text: "text-indigo-400/90", bar: "border-l-indigo-500", dot: "bg-indigo-500" },
  autre:   { label: "Autre",      text: "text-zinc-500", bar: "border-l-transparent", dot: "bg-zinc-700" },
};
const TOPIC_ORDER: Topic[] = ["msf", "oracle", "steven", "achat", "vente", "verrou", "pnl", "risque", "blocage", "marche", "systeme", "autre"];

const SYMBOLES = ["BTC", "ETH", "SOL", "XRP", "DOGE", "BNB"];

export function JournalTab({ logs, connected }: { logs: string[]; connected: boolean }) {
  const [search, setSearch] = useState("");
  const [topics, setTopics] = useState<Set<Topic>>(new Set());     // vide = tous
  const [symboles, setSymboles] = useState<Set<string>>(new Set()); // vide = tous
  const [seulErreurs, setSeulErreurs] = useState(false);
  const [recentDabord, setRecentDabord] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [wrapLines, setWrapLines] = useState(true);
  const [chips, setChips] = useState(true);
  const [copie, setCopie] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const classified = useMemo(
    () => logs.map((line) => {
      const c = classify(line);
      const sym = SYMBOLES.find((s) => line.includes(` ${s} `) || line.includes(`| ${s}:`)) ?? null;
      return { line, ...c, sym };
    }),
    [logs]
  );

  const counts = useMemo(() => {
    const c = Object.fromEntries(TOPIC_ORDER.map((t) => [t, 0])) as Record<Topic, number>;
    let err = 0, warn = 0;
    for (const e of classified) { c[e.topic]++; if (e.erreur) err++; if (e.warn) warn++; }
    return { par_topic: c, err, warn };
  }, [classified]);

  const filtered = useMemo(() => {
    let list = classified;
    if (topics.size) list = list.filter((l) => topics.has(l.topic));
    if (symboles.size) list = list.filter((l) => l.sym && symboles.has(l.sym));
    if (seulErreurs) list = list.filter((l) => l.erreur || l.warn);
    if (search.trim()) {
      const n = search.toLowerCase();
      list = list.filter((l) => l.line.toLowerCase().includes(n));
    }
    return recentDabord ? [...list].reverse() : list;
  }, [classified, topics, symboles, seulErreurs, search, recentDabord]);

  function toggle<T>(set: Set<T>, v: T, apply: (s: Set<T>) => void) {
    const n = new Set(set);
    n.has(v) ? n.delete(v) : n.add(v);
    apply(n);
  }

  const NEAR_BOTTOM_PX = 48;
  const isNearBottom = () => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  useEffect(() => {
    if (autoScroll && !recentDabord && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filtered, autoScroll, recentDabord]);

  function resumeAutoScroll() {
    setAutoScroll(true);
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }

  async function copierVisible() {
    try {
      await navigator.clipboard.writeText(filtered.map((f) => f.line).join("\n"));
      setCopie(true);
      setTimeout(() => setCopie(false), 1600);
    } catch { /* clipboard refuse (http, permission) -- on n'insiste pas */ }
  }

  function highlight(line: string) {
    if (!search.trim()) return line;
    const idx = line.toLowerCase().indexOf(search.toLowerCase());
    if (idx === -1) return line;
    return (
      <>
        {line.slice(0, idx)}
        <mark className="rounded bg-amber-500/30 text-amber-100">{line.slice(idx, idx + search.length)}</mark>
        {line.slice(idx + search.length)}
      </>
    );
  }

  const btn = (actif: boolean) =>
    `rounded-full px-2.5 py-1 text-[11px] font-medium transition ring-1 ${
      actif ? "bg-white/15 text-zinc-100 ring-white/25" : "bg-white/[0.03] text-zinc-500 ring-white/10 hover:bg-white/[0.07]"
    }`;

  return (
    <div className="space-y-3">
      {/* Compteurs par theme -- cliquables, cumulables */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <button
          onClick={() => { setTopics(new Set()); setSymboles(new Set()); setSeulErreurs(false); }}
          className={`rounded-xl border px-3 py-2 text-left transition ${
            topics.size === 0 && symboles.size === 0 && !seulErreurs
              ? "border-white/20 bg-white/10" : "border-white/8 bg-white/[0.02] hover:bg-white/5"
          }`}
        >
          <div className="text-[10.5px] text-zinc-500">Toutes lignes</div>
          <div className="text-lg font-semibold tabular-nums text-zinc-100">{logs.length}</div>
        </button>
        {TOPIC_ORDER.map((t) => {
          const m = TOPIC_META[t];
          const actif = topics.has(t);
          return (
            <button
              key={t}
              onClick={() => toggle(topics, t, setTopics)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                actif ? "border-white/25 bg-white/10" : "border-white/8 bg-white/[0.02] hover:bg-white/5"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10.5px] text-zinc-500">
                <span className={`h-2 w-2 shrink-0 rounded-full ${m.dot}`} />
                {m.label}
              </div>
              <div className={`text-lg font-semibold tabular-nums ${m.text}`}>{counts.par_topic[t]}</div>
            </button>
          );
        })}
      </div>

      <Card>
        {/* Barre de filtres */}
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher dans le journal..."
            className="min-w-[12rem] flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
          />
          <span className="tabular-nums text-[11px] text-zinc-500">
            {filtered.length} / {logs.length}
          </span>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-2">
          <span className="text-[10px] uppercase tracking-wide text-zinc-600">Symbole</span>
          {SYMBOLES.map((s) => (
            <button key={s} onClick={() => toggle(symboles, s, setSymboles)} className={btn(symboles.has(s))}>
              {s}
            </button>
          ))}
          <span className="ml-3 text-[10px] uppercase tracking-wide text-zinc-600">Vue</span>
          <button onClick={() => setSeulErreurs((v) => !v)} className={btn(seulErreurs)}>
            ⚠ Erreurs+alertes ({counts.err + counts.warn})
          </button>
          <button onClick={() => setRecentDabord((v) => !v)} className={btn(recentDabord)}>
            {recentDabord ? "↓ Recent en premier" : "↑ Chronologique"}
          </button>
          <button onClick={() => setChips((v) => !v)} className={btn(chips)}>
            Etiquettes
          </button>
          <button onClick={() => setWrapLines((v) => !v)} className={btn(wrapLines)}>
            Retour ligne
          </button>
          <button onClick={() => (autoScroll ? setAutoScroll(false) : resumeAutoScroll())} className={btn(autoScroll)}>
            {autoScroll ? "⏵ Auto-scroll" : "⏸ En pause"}
          </button>
          <button onClick={copierVisible} className={btn(false)}>
            {copie ? "✓ Copie" : "Copier le filtre"}
          </button>
          <a href="/admin/mmtrade/logfile" className={btn(false)}>
            Telecharger
          </a>
          <span className="ml-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10.5px] text-zinc-500">
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-red-500"}`} />
            {connected ? "flux actif" : "deconnecte"}
          </span>
        </div>

        <div
          ref={scrollRef}
          onScroll={() => { if (autoScroll && !isNearBottom()) setAutoScroll(false); }}
          onMouseDown={() => autoScroll && setAutoScroll(false)}
          onTouchStart={() => autoScroll && setAutoScroll(false)}
          className="max-h-[36rem] select-text overflow-y-auto rounded-lg bg-black/30 p-2 font-mono text-[10.5px] leading-relaxed"
        >
          {filtered.map((entry, i) => {
            const m = TOPIC_META[entry.topic];
            return (
              <div
                key={i}
                className={`flex gap-2 border-l-2 pl-2 ${m.bar} ${
                  entry.erreur ? "bg-red-500/[0.07]" : entry.warn ? "bg-amber-500/[0.05]" : ""
                }`}
              >
                {chips && (
                  <span className="mt-[1px] w-[52px] shrink-0 text-[9px] uppercase tracking-wide text-zinc-600">
                    {m.label}
                  </span>
                )}
                <span className={`${wrapLines ? "whitespace-pre-wrap break-all" : "whitespace-pre overflow-x-auto"} ${m.text}`}>
                  {highlight(entry.line)}
                </span>
              </div>
            );
          })}
          {filtered.length === 0 && <div className="text-zinc-600">Aucune ligne ne correspond a ces filtres.</div>}
        </div>
      </Card>
    </div>
  );
}
