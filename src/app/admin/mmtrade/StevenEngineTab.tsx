"use client";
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

// Steven Engine (Steven 03/09, "en plus de l'oracle, un moteur base sur le
// comportement du bot d'un ami" -- laggard/consensus cross-actifs sur les 6
// marches Up/Down 5min correles). Meme structure visuelle que StrategiesTab
// (Card/ToggleButton), mais avec les reglages numeriques du moteur --
// reglable en LIVE depuis le dashboard (steven_config() cote bot), pas des
// constantes figees dans le code.
export function StevenEngineTab({ snapshot }: { snapshot: any }) {
  const cfg = snapshot.steven_engine ?? {};
  const stats = snapshot.steven_stats ?? {};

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
          Polymarket fait tourner 6 marches Up/Down 5min correles (BTC · ETH · SOL · XRP · DOGE · BNB), correles
          73-85%. Quand la majorite part dans le meme sens et qu&apos;un actif traine derriere, ce moteur parie que le
          traineur rattrape le mouvement avant la cloture de la fenetre -- avec un vrai stop-loss et du DCA, contrairement
          a l&apos;oracle TWAP (certitude statistique, sans filet).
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

        <Card>
          <div className="text-sm font-medium">Detection du consensus &amp; du traineur</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Combien des 6 actifs doivent pencher du meme cote avant que le moteur cherche un traineur, et de combien
            ce traineur doit etre en retard sur la moyenne du groupe.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumField name="min_assets_agreeing" label="Min actifs d'accord" defaultValue={cfg.min_assets_agreeing ?? 4} step="1"
              hint="Combien des 6 marches doivent bouger dans le meme sens avant de chercher un traineur. Plus haut = plus strict, moins de trades." />
            <NumField name="laggard_gap" label="Ecart traineur" defaultValue={cfg.laggard_gap ?? 0.08}
              hint="Retard minimum (en prix) du traineur sur la moyenne du groupe pour qu'il soit pris." />
            <NumField name="buy_min_price" label="Prix d'achat min" defaultValue={cfg.buy_min_price ?? 0.47}
              hint="Le traineur n'est achete que si son prix est dans cette bande -- pas deja extreme, pas deja retourne." />
            <NumField name="buy_max_price" label="Prix d'achat max" defaultValue={cfg.buy_max_price ?? 0.62} />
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
          <div className="text-sm font-medium">DCA (moyenne a la baisse)</div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Si le prix baisse apres l&apos;entree, le moteur renforce la position en 2 paliers maximum plutot que de
            l&apos;abandonner tout de suite.
          </p>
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
            immediatement. C&apos;est la difference principale avec l&apos;oracle TWAP, qui n&apos;a aucun stop-loss par
            construction.
          </p>
          <div className="mt-3 max-w-[200px]">
            <NumField name="stoploss_price" label="Stop-loss ($)" defaultValue={cfg.stoploss_price ?? 0.20} />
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
