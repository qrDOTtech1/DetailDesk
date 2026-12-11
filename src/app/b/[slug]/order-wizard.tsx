"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { createPublicOrder } from "./actions";
import { formatCents } from "@/lib/utils";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Textarea } from "@/components/ui";
import { NfcConfigurator } from "@/components/nfc-configurator";
import { defaultConfig, legibilite, productImage, type NfcConfig, type NfcObjet } from "@/lib/nfc-catalog";

function objetOf(category: string): NfcObjet | null {
  return category === "nfc" ? "carte" : category === "keychain" ? "porte_cle" : null;
}

type Addon = { id: string; name: string; price_cents: number };
type Product = {
  id: string; name: string; description: string | null; category: string;
  price_cents: number; lead_days: number; image_url: string | null; addons: Addon[];
};

export function OrderWizard({ slug, products, stripeConnected, policy, prefill, initialProductId }: {
  slug: string; products: Product[]; stripeConnected: boolean; policy: string | null; initialProductId?: string;
  prefill?: { name?: string; email?: string; phone?: string };
}) {
  const router = useRouter();
  const [product, setProduct] = React.useState<Product | null>(() => products.find((p) => p.id === initialProductId) ?? null);
  const objet = product ? objetOf(product.category) : null;
  const [cfg, setCfg] = React.useState<NfcConfig | null>(() => {
    const p = products.find((x) => x.id === initialProductId);
    const o = p ? objetOf(p.category) : null;
    return o ? defaultConfig(o) : null;
  });
  function pick(p: Product) {
    setProduct(p); setSelectedAddons([]); setQty(1);
    const o = objetOf(p.category);
    setCfg(o ? (cfg && cfg.objet === o ? cfg : defaultConfig(o)) : null);
  }
  const [qty, setQty] = React.useState(1);
  const [selectedAddons, setSelectedAddons] = React.useState<string[]>([]);
  const [delivery, setDelivery] = React.useState<"pickup" | "ship">("pickup");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const addonsUnit = product
    ? product.addons.filter((a) => selectedAddons.includes(a.id)).reduce((s, a) => s + a.price_cents, 0)
    : 0;
  const total = product ? (product.price_cents + addonsUnit) * qty : 0;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!product) return;
    if (objet && cfg) {
      const pb = legibilite(cfg);
      if (pb.length > 0) { setError(pb[0]); return; }
    }
    setLoading(true); setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await createPublicOrder(slug, {
      service_id: product.id,
      quantity: qty,
      addon_ids: selectedAddons,
      customer_name: fd.get("customer_name"),
      customer_email: fd.get("customer_email"),
      customer_phone: fd.get("customer_phone") ?? "",
      personalization: fd.get("personalization") ?? "",
      config: objet && cfg ? cfg : undefined,
      delivery_method: delivery,
      shipping_address: fd.get("shipping_address") ?? "",
      notes: fd.get("notes") ?? "",
      promo_code: fd.get("promo_code") ?? "",
    });
    setLoading(false);
    if (res.error) { setError(res.error); return; }
    if ("checkoutUrl" in res && res.checkoutUrl) { window.location.href = res.checkoutUrl; return; }
    router.push(`/b/${slug}/confirmed/${res.bookingId}`);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">1. Choisis ton produit</CardTitle></CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {products.length === 0 && <p className="text-sm text-muted-foreground">Aucun produit disponible pour le moment.</p>}
          {products.map((p) => (
            <button key={p.id} type="button"
              onClick={() => pick(p)}
              className={`overflow-hidden rounded-md border text-left transition-colors hover:bg-accent ${product?.id === p.id ? "border-primary ring-1 ring-primary" : ""}`}>
              {productImage(p.category, p.image_url) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={productImage(p.category, p.image_url)!} alt={p.name} className="aspect-[4/3] w-full object-cover" loading="lazy" />
              )}
              <div className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{p.name}</p>
                  <p className="font-semibold">{formatCents(p.price_cents)}</p>
                </div>
                <p className="text-xs text-muted-foreground">Fabriqué en ~{p.lead_days} j</p>
                {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
              </div>
            </button>
          ))}
        </CardContent>
      </Card>

      {product && (
        <>
          <Card>
            <CardHeader><CardTitle className="text-base">2. {objet ? "Configure et visualise" : "Personnalise"}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Label>Quantité</Label>
                <Input type="number" min={1} max={500} value={qty} className="w-24"
                  onChange={(e) => setQty(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
              </div>
              {product.addons.length > 0 && (
                <div className="space-y-2">
                  <Label>Options</Label>
                  {product.addons.map((a) => (
                    <label key={a.id} className="flex cursor-pointer items-center justify-between rounded-md border p-3 text-sm hover:bg-accent">
                      <span className="flex items-center gap-2">
                        <input type="checkbox" checked={selectedAddons.includes(a.id)}
                          onChange={(e) => setSelectedAddons((prev) =>
                            e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id))} />
                        {a.name}
                      </span>
                      <span className="font-medium">+{formatCents(a.price_cents)}</span>
                    </label>
                  ))}
                </div>
              )}
              {objet && cfg ? (
                <div className="space-y-2 border-t pt-3">
                  <Label className="text-sm font-semibold">Configure ton {objet === "carte" ? "carte NFC" : "porte-clé NFC"}</Label>
                  <NfcConfigurator value={cfg} onChange={setCfg} />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  La personnalisation (texte, couleur…) se saisit dans le formulaire ci-dessous.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">3. Tes infos et livraison</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-3">
                {!objet && (
                  <div className="space-y-1.5">
                    <Label>Personnalisation (nom, texte, couleur, lien à encoder…)</Label>
                    <Textarea name="personalization" maxLength={500}
                      placeholder="Ex. « Garage Martin » — fond noir, lien avis Google" />
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>Nom complet</Label>
                    <Input name="customer_name" required defaultValue={prefill?.name ?? ""} /></div>
                  <div className="space-y-1.5"><Label>Email</Label>
                    <Input name="customer_email" type="email" required defaultValue={prefill?.email ?? ""} /></div>
                </div>
                <div className="space-y-1.5"><Label>Téléphone</Label>
                  <Input name="customer_phone" defaultValue={prefill?.phone ?? ""} /></div>

                <div className="space-y-1.5">
                  <Label>Réception</Label>
                  <div className="flex gap-2 text-sm">
                    {([["pickup", "Retrait à l'atelier"], ["ship", "Expédition"]] as const).map(([v, l]) => (
                      <button key={v} type="button" onClick={() => setDelivery(v)}
                        className={`rounded-md border px-3 py-1.5 ${delivery === v ? "border-primary bg-accent font-medium" : ""}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
                {delivery === "ship" && (
                  <div className="space-y-1.5"><Label>Adresse de livraison</Label>
                    <Textarea name="shipping_address" required placeholder="Nom, rue, code postal, ville" /></div>
                )}

                <div className="space-y-1.5">
                  <Label>Code promo (optionnel)</Label>
                  <Input name="promo_code" placeholder="BIENVENUE10" className="uppercase" />
                </div>
                <div className="space-y-1.5"><Label>Message (optionnel)</Label>
                  <Textarea name="notes" placeholder="Demandes particulières…" /></div>

                <div className="rounded-md bg-muted p-3 text-sm">
                  <p><strong>{qty > 1 ? `${qty} × ` : ""}{product.name}</strong></p>
                  {addonsUnit > 0 && <p>Options : +{formatCents(addonsUnit)} / unité</p>}
                  <p>Total : <strong>{formatCents(total)}</strong></p>
                  {stripeConnected
                    ? <p>Paiement sécurisé en ligne à l&apos;étape suivante.</p>
                    : <p>Paiement à la remise de la commande.</p>}
                  {policy && <p className="mt-1 text-xs text-muted-foreground">{policy}</p>}
                </div>

                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "…" : stripeConnected ? `Commander et payer (${formatCents(total)})` : "Confirmer la commande"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
