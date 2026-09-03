"use client";
import { useState } from "react";
import { toggleStevenEngine, saveStevenEngineForm, setStevenEngine } from "./actions";

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/8 bg-white/[0.03] p-4 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset] backdrop-blur-sm ${className}`}>
      {children}
    </div>
  );
}

function ToggleButton({ label, on, form, name }: { label: string; on: boolean; form: (fd: FormData) => void; name: string }) {
  return (
    <form action={form}>
      <input type="hidden" name={name} value={String(on)} />
      <button
        className={`w-full rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
          on ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-white/[0.03] text-zinc-400 ring-1 ring-white/8 hover:bg-white/8"
        }`}
      >
        <div className="flex items-center justify-between">
          <span>{label}</span>
          <span className="text-[11px] font-normal">{on ? "ON" : "off"}</span>
        </div>
      </button>
    </form>
  );
}

function NumField({ name, label, defaultValue, step = "0.01", hint }: { name: string; label: string; defaultValue: number; step?: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-zinc-500" title={hint}>
        {label} {hint && <span className="cursor-help text-zinc-600">(?)</span>}
      </span>
      <input
        name={name}
        type="number"
        step={step}
        defaultValue={defaultValue}
        className="w-full rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-sm text-zinc-100"
      />
    </label>
  );
}

// Consensus Strictness (Steven 03/09, "CE NE SONT PAS DES PRESET ! quand mon
// pote clique sur balanced ca ne modifie pas ses reglages") -- confirme par
// capture d'ecran : sur le produit de reference, cliquer Balanced/Selective/
// Aggressive NE TOUCHE PAS min_assets_agreeing/laggard_gap/buy price range
// (restes a leurs valeurs custom apres le clic). C'est un reglage INDEPENDANT
// -- vu le texte "Selective acts only when the read is STRONG AND CONFIRMED",
// il ne pilote que confirmation_secs (le signal doit tenir dans le temps),
// rien d'autre.
const CONSENSUS_PRESETS: Record<string, { label: string; hint: string; patch: Record<string, unknown> }> = {
  selective: { label: "Selective", hint: "firm agreement", patch: { confirmation_secs: 45 } },
  balanced: { label: "Balanced", hint: "moderate", patch: { confirmation_secs: 30 } },
  aggressive: { label: "Aggressive", hint: "most laggards", patch: { confirmation_secs: 0 } },
};

const DCA_PRESETS: Record<string, { label: string; hint: string; patch: Record<string, unknown> }> = {
  standard: { label: "Standard", hint: "+$3 then +$2.50 on dips · ceiling $10.50", patch: { dca_mode: "standard", dca1_add_usd: 3, dca2_add_usd: 2.5, max_per_trade_usd: 10.5 } },
  off: { label: "Off", hint: "a single position, no top-ups", patch: { dca_mode: "off", dca1_add_usd: 0, dca2_add_usd: 0, max_per_trade_usd: 10 } },
  capped: { label: "Capped", hint: "one modest top-up · lower ceiling", patch: { dca_mode: "capped", dca1_add_usd: 2, dca2_add_usd: 0, max_per_trade_usd: 7 } },
  on_confirm: { label: "On confirm", hint: "top up only while consensus still agrees", patch: { dca_mode: "on_confirm", dca1_add_usd: 3, dca2_add_usd: 2.5, max_per_trade_usd: 10.5 } },
};

function PresetButton({ active, label, hint, onClick }: { active: boolean; label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-3 py-2.5 text-left transition ${
        active ? "bg-orange-500/15 ring-1 ring-orange-500/40" : "bg-white/[0.03] ring-1 ring-white/8 hover:bg-white/8"
      }`}
    >
      <div className={`text-xs font-semibold ${active ? "text-orange-200" : "text-zinc-300"}`}>{label.toUpperCase()}</div>
      <div className="text-[10px] text-zinc-500">{hint}</div>
    </button>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

// Steven Engine (Steven 03/09, "en plus de l'oracle, un moteur base sur le
// comportement du bot d'un ami" -- laggard/consensus cross-actifs sur les 6
// marches Up/Down 5min correles). Parite de champs avec le dashboard de
// reference (Steven 03/09, "je dois retrouver chaque parametre present sur
// screen") : presets consensus/DCA, bande a eviter, heures coupees (UTC),
// inversion sur serie -- en plus des reglages numeriques deja presents.
export function StevenEngineTab({ snapshot }: { snapshot: any }) {
  const cfg = snapshot.steven_engine ?? {};
  const stats = snapshot.steven_stats ?? {};
  const [skipHours, setSkipHours] = useState<number[]>(cfg.skip_hours ?? []);
  const [streakOn, setStreakOn] = useState<boolean>(!!cfg.streak_reversal_enabled);

  function toggleHour(h: number) {
    setSkipHours((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h].sort((a, b) => a - b)));
  }

  return (
    <div className="space-y-5">
      <Card className="border-orange-500/20 bg-orange-500/[0.04]">
        <div className="flex items-center gap-2">
          <div className="text-sm font-medium text-orange-200">Steven Engine</div>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${cfg.enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-zinc-500"}`}>
            {cfg.enabled ? "Active" : "Inactif"}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
          Polymarket fait tourner 6 marches Up/Down 5min sur des cryptos correlees (BTC · ETH · SOL · XRP · DOGE ·
          BNB, correles 73-85%). Quand la majorite des PRIX sous-jacents derive dans le meme sens et qu&apos;un actif
          traine derriere, ce moteur parie que le traineur rattrape le mouvement avant la cloture -- avec un vrai
          stop-loss et du DCA, contrairement a l&apos;oracle TWAP (certitude statistique, sans filet).
        </p>
        <div className="mt-3">
          <ToggleButton label="Steven Engine" on={!!cfg.enabled} form={toggleStevenEngine} name="enabled" />
        </div>
      </Card>

      {stats && (
        <Card>
          <div className="text-sm font-medium">Stats live</div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-center text-[11px] text-zinc-400 sm:grid-cols-5">
            <div>
              <div className="text-zinc-200 tabular-nums">{stats.open_positions ?? 0}</div>positions ouvertes
            </div>
            <div>
              <div className="text-zinc-200 tabular-nums">{(stats.open_cost ?? 0).toFixed?.(2) ?? stats.open_cost}$</div>expo engagee
            </div>
            <div>
              <div className="text-zinc-200 tabular-nums">{stats.trades ?? 0}</div>trades clotures
            </div>
            <div>
              <div className="text-zinc-200 tabular-nums">{stats.win_rate != null ? `${stats.win_rate}%` : "-"}</div>win rate
            </div>
            <div>
              <div className={(stats.pnl ?? 0) >= 0 ? "text-emerald-400 tabular-nums" : "text-red-400 tabular-nums"}>
                {(stats.pnl ?? 0) >= 0 ? "+" : ""}
                {stats.pnl ?? 0}$
              </div>
              pnl
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="text-sm font-medium">Rigueur du consensus</div>
        <p className="mt-1 text-[11px] text-zinc-500">
          A quel point le moteur est strict avant d&apos;acheter le traineur -- applique immediatement min actifs
          d&apos;accord, ecart traineur et bande de prix. Modifiables individuellement plus bas ensuite.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {Object.entries(CONSENSUS_PRESETS).map(([key, p]) => (
            <PresetButton
              key={key}
              active={cfg.consensus_preset === key}
              label={p.label}
              hint={p.hint}
              onClick={() => setStevenEngine({ ...p.patch, consensus_preset: key })}
            />
          ))}
        </div>
      </Card>

      <Card>
        <div className="text-sm font-medium">Direction des paris</div>
        <p className="mt-1 text-[11px] text-zinc-500">
          Quel(s) sens le moteur peut prendre. Desactiver un sens bloque completement les nouvelles entrees dans ce
          sens -- ne touche pas les positions deja ouvertes.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <ToggleButton label="UP setups" on={!!cfg.allow_up} form={(fd) => setStevenEngine({ allow_up: fd.get("allow_up") !== "true" })} name="allow_up" />
          <ToggleButton label="DOWN setups" on={!!cfg.allow_down} form={(fd) => setStevenEngine({ allow_down: fd.get("allow_down") !== "true" })} name="allow_down" />
        </div>
      </Card>

      <form action={saveStevenEngineForm}>
        <input type="hidden" name="allow_up" value={String(!!cfg.allow_up)} />
        <input type="hidden" name="allow_down" value={String(!!cfg.allow_down)} />
        <input type="hidden" name="skip_hours" value={JSON.stringify(skipHours)} />
        <input type="hidden" name="streak_reversal_enabled" value={String(streakOn)} />

        <Card>
          <div className="text-sm font-medium">Detection du consensus &amp; du traineur</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Combien des 6 actifs doivent bouger dans le meme sens avant que le moteur cherche un traineur, et de
            combien ce traineur doit etre en retard sur la moyenne du groupe.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumField name="min_assets_agreeing" label="Min actifs d'accord" defaultValue={cfg.min_assets_agreeing ?? 4} step="1"
              hint="Combien des 6 marches doivent bouger dans le meme sens avant de chercher un traineur. Plus haut = plus strict, moins de trades." />
            <NumField name="laggard_gap" label="Ecart traineur" defaultValue={cfg.laggard_gap ?? 0.08}
              hint="Retard minimum (fraction du mouvement moyen du groupe non encore suivi) pour qu'un actif soit pris comme traineur." />
            <NumField name="buy_min_price" label="Prix d'achat min (traineur)" defaultValue={cfg.buy_min_price ?? 0.47}
              hint="Le traineur n'est achete que si son PROPRE marche de prediction est dans cette bande -- pas deja extreme, pas deja retourne." />
            <NumField name="buy_max_price" label="Prix d'achat max (traineur)" defaultValue={cfg.buy_max_price ?? 0.62} />
            <NumField name="move_epsilon" label="Seuil de mouvement" defaultValue={cfg.move_epsilon ?? 0.0003} step="0.0001"
              hint="Mouvement de prix minimum pour qu'un actif compte comme 'parti' dans un sens (sinon neutre). Backteste sur 24h reelles : 0.0003 (0.03%) donne le meilleur resultat -- trop bas capte du bruit, trop haut bloque presque tous les signaux." />
            <NumField name="confirmation_secs" label="Confirmation (s)" defaultValue={cfg.confirmation_secs ?? 30} step="5"
              hint="Le signal (cote + traineur) doit tenir ce nombre de secondes avant l'achat -- filtre les retournements express juste apres l'entree. Backteste : win rate 62%->67%, pnl/trade +1.56$->+2.42$, mais moins de trades. 0 = achat immediat." />
          </div>
        </Card>

        <Card className="mt-5">
          <div className="text-sm font-medium">Bande a eviter (optionnel)</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Les entrees dont le prix tombe dans cette bande sont ignorees. Laisser les deux a 0 pour desactiver.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:w-1/2">
            <NumField name="avoid_min_price" label="Jamais entre" defaultValue={cfg.avoid_min_price ?? 0} />
            <NumField name="avoid_max_price" label="et" defaultValue={cfg.avoid_max_price ?? 0} />
          </div>
        </Card>

        <Card className="mt-5">
          <div className="text-sm font-medium">Taille des positions</div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumField name="initial_buy_usd" label="Achat initial ($)" defaultValue={cfg.initial_buy_usd ?? 10} step="0.5" />
            <NumField name="max_concurrent" label="Max positions simultanees" defaultValue={cfg.max_concurrent ?? 4} step="1" />
            <NumField name="bankroll_usd" label="Bankroll totale ($)" defaultValue={cfg.bankroll_usd ?? 20} step="1"
              hint="Expo totale maximum de ce moteur, tous actifs confondus." />
            <NumField name="max_per_trade_usd" label="Max par trade ($)" defaultValue={cfg.max_per_trade_usd ?? 10.5} step="0.5"
              hint="Plafond incluant l'achat initial + tout le DCA sur une meme position." />
          </div>
        </Card>

        <Card className="mt-5">
          <div className="text-sm font-medium">Comportement DCA (moyenne a la baisse)</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Si le prix baisse apres l&apos;entree. &quot;On confirm&quot; ne renforce que si le consensus tient
            TOUJOURS sur cet actif au moment du palier -- pas une moyenne a la baisse aveugle.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(DCA_PRESETS).map(([key, p]) => (
              <PresetButton
                key={key}
                active={cfg.dca_mode === key}
                label={p.label}
                hint={p.hint}
                onClick={() => setStevenEngine(p.patch)}
              />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <NumField name="dca_trigger_drop" label="Declencheur (baisse $)" defaultValue={cfg.dca_trigger_drop ?? 0.09}
              hint="Chaque palier se declenche a ce montant de baisse supplementaire depuis l'entree initiale." />
            <NumField name="dca1_add_usd" label="Palier 1 ($)" defaultValue={cfg.dca1_add_usd ?? 3} step="0.5" />
            <NumField name="dca2_add_usd" label="Palier 2 ($)" defaultValue={cfg.dca2_add_usd ?? 2.5} step="0.5" />
          </div>
        </Card>

        <Card className="mt-5 border-red-500/20 bg-red-500/[0.04]">
          <div className="text-sm font-medium text-red-300">Stop-loss</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Prix ABSOLU (pas un %) : si le prix de la position tombe a ce niveau ou en dessous, tout est vendu
            immediatement. C&apos;est la difference principale avec l&apos;oracle TWAP, qui n&apos;a aucun stop-loss
            par construction. Mettre <strong>0</strong> desactive completement le stop-loss (hold to resolution comme
            l&apos;oracle sur cette position -- risque de -100% assume).
          </p>
          <div className="mt-3 max-w-[200px]">
            <NumField name="stoploss_price" label="Stop-loss ($) -- 0 = desactive" defaultValue={cfg.stoploss_price ?? 0.20} />
          </div>
        </Card>

        <Card className="mt-5">
          <div className="text-sm font-medium">Heures de trading (UTC)</div>
          <p className="mt-1 text-[11px] text-zinc-500">Clique une heure pour la couper. Enregistre avec le bouton en bas.</p>
          <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {HOURS.map((h) => {
              const skipped = skipHours.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => toggleHour(h)}
                  className={`rounded-lg px-1 py-2 text-center text-[11px] font-medium transition ${
                    skipped ? "bg-red-500/15 text-red-300 ring-1 ring-red-500/30 line-through" : "bg-white/[0.05] text-zinc-300 ring-1 ring-white/8 hover:bg-white/10"
                  }`}
                >
                  {String(h).padStart(2, "0")}
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="mt-5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">Inversion sur serie (optionnel)</div>
            <button
              type="button"
              onClick={() => setStreakOn((v) => !v)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                streakOn ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30" : "bg-white/5 text-zinc-500 ring-1 ring-white/8"
              }`}
            >
              {streakOn ? "ON" : "off"}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Si N paris de suite ont ete places du meme cote, le moteur prend le cote OPPOSE pour le suivant.
          </p>
          <div className="mt-3 max-w-[160px]">
            <NumField name="streak_reversal_n" label="N paris consecutifs" defaultValue={cfg.streak_reversal_n ?? 7} step="1" />
          </div>
        </Card>

        <div className="mt-5">
          <button className="rounded-full bg-orange-500/15 px-5 py-2 text-[12px] font-medium text-orange-300 ring-1 ring-orange-500/30 transition hover:bg-orange-500/25">
            Enregistrer les reglages
          </button>
        </div>
      </form>
    </div>
  );
}
