import { describe, it, expect } from "vitest";
import { computeDeposit, slugify } from "@/lib/utils";
import { serviceSchema, promotionSchema, publicOrderSchema } from "@/lib/validators";
import { MODELES, applyModele, defaultConfig, legibilite, summarize, toEngineSettings, nfcConfigSchema } from "@/lib/nfc-catalog";

// normalizePhone lives in sms.ts which imports the Prisma client (heavy in
// unit tests) — re-tested here through a local copy of the same contract.
import { normalizePhone } from "@/lib/sms";

describe("computeDeposit", () => {
  it("returns 0 when deposit not required", () => {
    expect(computeDeposit({ deposit_required: false, deposit_type: "fixed", deposit_value: 2000, price_cents: 8900 })).toBe(0);
  });
  it("fixed deposit returns the value", () => {
    expect(computeDeposit({ deposit_required: true, deposit_type: "fixed", deposit_value: 2000, price_cents: 8900 })).toBe(2000);
  });
  it("percent deposit rounds correctly", () => {
    expect(computeDeposit({ deposit_required: true, deposit_type: "percent", deposit_value: 30, price_cents: 49900 })).toBe(14970);
    expect(computeDeposit({ deposit_required: true, deposit_type: "percent", deposit_value: 33, price_cents: 100 })).toBe(33);
  });
});

describe("slugify", () => {
  it("normalizes accents and spaces", () => {
    expect(slugify("Shine Détailing Pro !")).toBe("shine-detailing-pro");
  });
});

describe("normalizePhone", () => {
  it("converts FR numbers to E.164", () => {
    expect(normalizePhone("06 12 34 56 78")).toBe("+33612345678");
    expect(normalizePhone("0612345678")).toBe("+33612345678");
    expect(normalizePhone("+33612345678")).toBe("+33612345678");
  });
  it("rejects garbage", () => {
    expect(normalizePhone("hello")).toBeNull();
    expect(normalizePhone("12")).toBeNull();
  });
});

describe("validators", () => {
  it("serviceSchema converts euros and rejects >100% deposits", () => {
    const ok = serviceSchema.safeParse({
      name: "Intérieur", category: "interior", price_euros: "89",
      lead_days: "3", deposit_required: true,
      deposit_type: "percent", deposit_value: "30", rebook_after_days: "60", is_active: true,
    });
    expect(ok.success).toBe(true);
    const bad = serviceSchema.safeParse({
      name: "X2", category: "other", price_euros: "10", lead_days: "3",
      deposit_required: true, deposit_type: "percent", deposit_value: "150",
      rebook_after_days: "0", is_active: true,
    });
    expect(bad.success).toBe(false);
  });

  it("promotionSchema enforces code format", () => {
    expect(promotionSchema.safeParse({
      code: "BIENVENUE10", discount_type: "percent", discount_value: "10", usage_limit: "0",
    }).success).toBe(true);
    expect(promotionSchema.safeParse({
      code: "hé hé!", discount_type: "percent", discount_value: "10", usage_limit: "0",
    }).success).toBe(false);
  });

  it("publicOrderSchema rejects forged payloads and requires an address for shipping", () => {
    expect(publicOrderSchema.safeParse({
      service_id: "not-a-uuid", quantity: 1, delivery_method: "pickup",
      customer_name: "K", customer_email: "bad",
    }).success).toBe(false);
    const base = {
      service_id: "3f1f6c1e-8a53-4c9e-9a38-5a1c6d4e2b10", quantity: "2",
      customer_name: "Karim", customer_email: "k@example.com",
    };
    expect(publicOrderSchema.safeParse({ ...base, delivery_method: "pickup" }).success).toBe(true);
    expect(publicOrderSchema.safeParse({ ...base, delivery_method: "ship" }).success).toBe(false);
    expect(publicOrderSchema.safeParse({
      ...base, delivery_method: "ship", shipping_address: "12 rue de la Paix, 06000 Nice",
    }).success).toBe(true);
    expect(publicOrderSchema.safeParse({ ...base, quantity: "0", delivery_method: "pickup" }).success).toBe(false);
  });
});

describe("configurateur NFC (catalogue calqué sur le moteur 3DLAB)", () => {
  it("chaque modèle donne une config valide et lisible par défaut, carte comme porte-clé", () => {
    for (const k of Object.keys(MODELES)) {
      for (const objet of ["carte", "porte_cle"] as const) {
        const cfg = defaultConfig(objet, k);
        expect(nfcConfigSchema.safeParse(cfg).success, `${objet}/${k}`).toBe(true);
        expect(legibilite(cfg), `${objet}/${k}`).toEqual([]);
      }
    }
  });
  it("refuse un nom trop long (capitales sous le minimum du moteur)", () => {
    const cfg = { ...defaultConfig("porte_cle", "mecanique"), nom: "Garage Lefèvre Mécanique Automobile Nice" };
    expect(legibilite(cfg).length).toBeGreaterThan(0);
  });
  it("applyModele garde l'identité et change le design", () => {
    const base = { ...defaultConfig("carte", "avocat"), nom: "Moi" };
    const c = applyModele(base, "btp");
    expect(c.nom).toBe("Moi");
    expect(c.modele).toBe("btp");
    expect(c.picto).toBe(MODELES.btp.picto);
  });
  it("les réglages exportés utilisent les clés du moteur", () => {
    const e = toEngineSettings({ ...defaultConfig("porte_cle", "coiffure"), police: "script", inverse: true });
    expect(e.objet).toBe("porte_cle");
    expect(e.police).toBe("lobster");
    expect(e.nfc_taille).toBe(25);
    expect((e.couleurs_filament as { fond: { nom: string } }).fond.nom).toBe("Or soie"); // inversé : l'accent devient le fond
    expect(summarize(defaultConfig("carte", "avocat"))).toContain("Avocat");
  });
});
