"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/auth";
import { normalizeBotUrl } from "./botUrl";

async function callBot(path: string, options: RequestInit = {}) {
  const rawBase = process.env.MMTRADE_API_URL;
  const token = process.env.MMTRADE_API_TOKEN;
  if (!rawBase || !token) throw new Error("MMTRADE_API_URL / MMTRADE_API_TOKEN non configures");
  const base = normalizeBotUrl(rawBase);
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...options.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`bot ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function startBot() {
  await requirePlatformAdmin();
  await callBot("/api/start", { method: "POST" });
  revalidatePath("/admin/mmtrade");
}

export async function stopBot() {
  await requirePlatformAdmin();
  await callBot("/api/stop", { method: "POST" });
  revalidatePath("/admin/mmtrade");
}

export async function setSymbolMode(formData: FormData) {
  await requirePlatformAdmin();
  const symbol = String(formData.get("symbol"));
  const mode = String(formData.get("mode"));
  await callBot("/api/mode", { method: "POST", body: JSON.stringify({ symbol, mode }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleOpportunity(formData: FormData) {
  await requirePlatformAdmin();
  const symbol = String(formData.get("symbol"));
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/opportunity", { method: "POST", body: JSON.stringify({ symbol, enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleRiskFree(formData: FormData) {
  await requirePlatformAdmin();
  const symbol = String(formData.get("symbol"));
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/risk-free", { method: "POST", body: JSON.stringify({ symbol, enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleMarketMaker(formData: FormData) {
  await requirePlatformAdmin();
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/marketmaker", { method: "POST", body: JSON.stringify({ enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleDeltaNeutral(formData: FormData) {
  await requirePlatformAdmin();
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/deltaneutral", { method: "POST", body: JSON.stringify({ enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleUltrapoly(formData: FormData) {
  await requirePlatformAdmin();
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/ultrapoly", { method: "POST", body: JSON.stringify({ enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleUltrapolyReal(formData: FormData) {
  await requirePlatformAdmin();
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/ultrapoly-real", { method: "POST", body: JSON.stringify({ enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function setArbBudget(formData: FormData) {
  await requirePlatformAdmin();
  const arb_budget = Number(formData.get("arb_budget"));
  await callBot("/api/arb-budget", { method: "POST", body: JSON.stringify({ arb_budget }) });
  revalidatePath("/admin/mmtrade");
}

export async function setStevenEngine(patch: Record<string, unknown>) {
  await requirePlatformAdmin();
  await callBot("/api/steven-engine", { method: "POST", body: JSON.stringify(patch) });
  revalidatePath("/admin/mmtrade");
}

export async function toggleStevenEngine(formData: FormData) {
  await requirePlatformAdmin();
  const enabled = formData.get("enabled") === "true";
  await callBot("/api/steven-engine", { method: "POST", body: JSON.stringify({ enabled: !enabled }) });
  revalidatePath("/admin/mmtrade");
}

export async function saveStevenEngineForm(formData: FormData) {
  await requirePlatformAdmin();
  const patch: Record<string, unknown> = {};
  const numericFields = [
    "min_assets_agreeing", "laggard_gap", "initial_buy_usd", "max_concurrent",
    "buy_min_price", "buy_max_price", "bankroll_usd", "max_per_trade_usd",
    "dca1_add_usd", "dca2_add_usd", "dca_trigger_drop", "stoploss_price",
    "avoid_min_price", "avoid_max_price", "streak_reversal_n", "move_epsilon", "confirmation_secs",
  ];
  for (const f of numericFields) {
    const v = formData.get(f);
    if (v !== null && v !== "") patch[f] = Number(v);
  }
  patch.allow_up = formData.get("allow_up") === "true";
  patch.allow_down = formData.get("allow_down") === "true";
  patch.streak_reversal_enabled = formData.get("streak_reversal_enabled") === "true";
  const skipHoursRaw = formData.get("skip_hours");
  if (typeof skipHoursRaw === "string") {
    try {
      const parsed = JSON.parse(skipHoursRaw);
      if (Array.isArray(parsed)) patch.skip_hours = parsed;
    } catch {
      // ignore -- champ absent/invalide, on n'ecrase pas skip_hours cote bot
    }
  }
  await callBot("/api/steven-engine", { method: "POST", body: JSON.stringify(patch) });
  revalidatePath("/admin/mmtrade");
}

export async function resetKillswitch() {
  await requirePlatformAdmin();
  await callBot("/api/killswitch/reset", { method: "POST" });
  revalidatePath("/admin/mmtrade");
}

export async function resetMarketMakerKill() {
  await requirePlatformAdmin();
  await callBot("/api/marketmaker/reset-kill", { method: "POST" });
  revalidatePath("/admin/mmtrade");
}

// RAZ (remise a zero des compteurs/stats internes -- ne touche jamais aux
// fonds reels ni au mode de trading). Bouton volontairement isole dans la
// zone danger de l'onglet Strategies, jamais dans la vue d'ensemble.
export async function razCounters() {
  await requirePlatformAdmin();
  await callBot("/api/raz", { method: "POST" });
  revalidatePath("/admin/mmtrade");
}

export async function setFloor(formData: FormData) {
  await requirePlatformAdmin();
  // le bot accepte 0 explicitement (voir set_floor : "if not (0 <= v <= 100000)")
  // -> laisser la valeur telle quelle, ne PAS la traiter comme falsy/absente.
  const floor = Number(formData.get("floor"));
  await callBot("/api/floor", { method: "POST", body: JSON.stringify({ floor }) });
  revalidatePath("/admin/mmtrade");
}

export async function updateKillswitchConfig(formData: FormData) {
  await requirePlatformAdmin();
  const body = {
    enabled: formData.get("enabled") === "on",
    cash_floor_usd: Number(formData.get("cash_floor_usd")),
    max_session_loss_usd: Number(formData.get("max_session_loss_usd")),
    max_global_consec_losses: Number(formData.get("max_global_consec_losses")),
  };
  await callBot("/api/killswitch", { method: "POST", body: JSON.stringify(body) });
  revalidatePath("/admin/mmtrade");
}
