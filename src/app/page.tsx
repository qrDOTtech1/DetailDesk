import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/utils";
import { Button } from "@/components/ui";
import { productImage } from "@/lib/nfc-catalog";
import { Logo, BRAND_TAGLINE } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

const catLabels: Record<string, string> = {
  nfc: "Cartes NFC", keychain: "Porte-clés", bookmark: "Marque-pages",
  token_clip: "Clips jetons", custom: "Sur mesure",
};

export default async function Home() {
  const [products, workshops] = await Promise.all([
    db.service.findMany({
      where: { isActive: true, business: { isActive: true, isTest: false } },
      orderBy: { createdAt: "desc" }, take: 24,
      select: {
        id: true, name: true, description: true, category: true, priceCents: true, imageUrl: true,
        business: { select: { name: true, slug: true } },
      },
    }),
    db.business.findMany({
      where: { isActive: true, isTest: false, services: { some: { isActive: true } } },
      select: { name: true, slug: true, address: true, description: true },
      orderBy: { createdAt: "asc" }, take: 12,
    }),
  ]);

  return (
    <main className="min-h-screen flex flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/"><Logo size={30} /></Link>
          <nav className="flex items-center gap-2">
            <Link href="#catalogue"><Button variant="ghost" className="hidden sm:inline-flex">Catalogue</Button></Link>
            <Link href="/login"><Button variant="ghost">Connexion</Button></Link>
            <Link href="/signup"><Button>Devenir atelier</Button></Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <section className="border-b">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{BRAND_TAGLINE}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
            Cartes NFC, porte-clés et pièces imprimées en 3D, personnalisés
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Choisis ton produit, personnalise-le, reçois-le chez toi ou retire-le à l&apos;atelier.
            Fabriqué sur commande par les ateliers SHW 3DLAB.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/configurateur"><Button size="lg">Configurer ma carte NFC</Button></Link>
            <Link href="#catalogue"><Button size="lg" variant="outline">Voir le catalogue</Button></Link>
                      </div>
        </div>
      </section>

      <section className="border-b bg-muted/30">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Nouveau · configurateur en direct</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight">Ta carte et ton porte-clé NFC, conçus sous tes yeux</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Choisis un modèle selon ton métier, saisis ton nom et ton lien : la photo de ton objet est calculée
            par le moteur de rendu SHW 3DLAB, avec ses règles de lisibilité. Un contact du téléphone ouvre ton lien.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              ["Carte de visite NFC", "Formats carte bancaire, Europe, US, Japon, mini — 13 modèles métiers.", "/configurateur", "/nfc-photos/carte-avocat-face.jpg"],
              ["Porte-clé NFC", "9 formes : capsule, médaille, écusson, goutte, étiquette…", "/configurateur?objet=porte_cle", "/nfc-photos/porte_cle-mecanique-trois_quarts.jpg"],
            ].map(([t, d, href, img]) => (
              <Link key={t} href={href} className="overflow-hidden rounded-lg border bg-background transition-colors hover:bg-accent">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt={t} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                <div className="p-5">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                <p className="mt-3 text-sm font-medium underline">Ouvrir le configurateur →</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="catalogue" className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="text-2xl font-bold tracking-tight">Catalogue</h2>
          {products.length === 0 ? (
            <p className="mt-4 text-muted-foreground">La boutique ouvre bientôt — les premiers produits arrivent.</p>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[...products].sort((a, b) => Number(["nfc", "keychain"].includes(b.category)) - Number(["nfc", "keychain"].includes(a.category))).slice(0, 12).map((p) => (
                <Link key={p.id} href={`/b/${p.business.slug}`}
                  className="group overflow-hidden rounded-lg border transition-colors hover:bg-accent">
                  {productImage(p.category, p.imageUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={productImage(p.category, p.imageUrl)!} alt={p.name} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-muted text-3xl">🛍️</div>
                  )}
                  <div className="p-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {catLabels[p.category] ?? "Boutique"}
                    </p>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-sm font-semibold">{formatCents(p.priceCents)}</p>
                    <p className="text-xs text-muted-foreground">{p.business.name}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {workshops.length > 0 && (
        <section className="border-t bg-muted/30">
          <div className="mx-auto max-w-5xl px-4 py-12">
            <h2 className="text-2xl font-bold tracking-tight">Nos ateliers</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {workshops.map((w) => (
                <Link key={w.slug} href={`/b/${w.slug}`} className="rounded-lg border bg-background p-4 hover:bg-accent">
                  <p className="font-semibold">{w.name}</p>
                  {w.address && <p className="text-xs text-muted-foreground">{w.address}</p>}
                  {w.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{w.description}</p>}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground">
          <span>DetailDesk — {BRAND_TAGLINE}</span>
          <span className="flex gap-3">
            <Link href="/legal/cgv" className="underline">CGV</Link>
            <Link href="/legal/mentions-legales" className="underline">Mentions légales</Link>
            <Link href="/legal/confidentialite" className="underline">Confidentialité</Link>
          </span>
        </div>
      </footer>
    </main>
  );
}
