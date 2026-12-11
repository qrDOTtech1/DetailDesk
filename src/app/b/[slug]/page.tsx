import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { OrderWizard } from "./order-wizard";
import { BRAND_TAGLINE } from "@/components/logo";

export default async function PublicShopPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string; email?: string; phone?: string; p?: string }>;
}) {
  const { slug } = await params;
  const prefill = await searchParams;

  const business = await db.business.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true, name: true, slug: true, email: true, phone: true, address: true,
      logoUrl: true, coverPhotoUrl: true, description: true,
      cancellationPolicy: true, stripeConnected: true, businessType: true,
      settings: { select: { showPublicGallery: true } },
    },
  });
  if (!business) notFound();

  const shopPhotos = await db.businessPhoto.findMany({
    where: { businessId: business.id, kind: "gallery" },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, caption: true },
    take: 12,
  });

  // public gallery: only shareable+visible photos of consenting customers
  let galleryPhotos: { id: string; kind: string; caption: string | null }[] = [];
  if (business.settings?.showPublicGallery) {
    const candidates = await db.bookingPhoto.findMany({
      where: { businessId: business.id, isShareable: true, isPublicVisible: true },
      include: { booking: { select: { customerId: true } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], take: 60,
    });
    const ownerIds = [...new Set(candidates
      .map((p) => p.customerId ?? p.booking?.customerId)
      .filter((x): x is string => Boolean(x)))];
    const consents = await db.customerConsent.findMany({
      where: { customerId: { in: ownerIds }, consentType: "public_photos", granted: true },
      select: { customerId: true },
    });
    const consented = new Set(consents.map((c) => c.customerId));
    galleryPhotos = candidates
      .filter((p) => {
        const owner = p.customerId ?? p.booking?.customerId;
        return owner && consented.has(owner);
      })
      .slice(0, 12)
      .map((p) => ({ id: p.id, kind: p.kind, caption: p.caption }));
  }

  const services = await db.service.findMany({
    where: { businessId: business.id, isActive: true },
    orderBy: { priceCents: "asc" },
    select: {
      id: true, name: true, description: true, category: true, priceCents: true,
      durationMinutes: true, imageUrl: true,
      addons: {
        where: { isActive: true }, orderBy: { createdAt: "asc" },
        select: { id: true, name: true, priceCents: true },
      },
    },
  });

  return (
    <main className="min-h-screen bg-muted/40">
      {business.coverPhotoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={business.coverPhotoUrl} alt="" className="h-40 w-full object-cover sm:h-56" />
      )}
      <div className="mx-auto max-w-3xl px-4 py-8">
        <header className={`mb-6 text-center ${business.coverPhotoUrl ? "-mt-14" : ""}`}>
          {business.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logoUrl} alt={business.name}
              className="mx-auto mb-3 h-16 w-16 rounded-full border-4 border-background object-cover shadow-sm" />
          )}
          <h1 className="text-2xl font-bold">{business.name}</h1>
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{BRAND_TAGLINE}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {[business.address, business.phone, business.email].filter(Boolean).join(" · ")}
          </p>
          {business.description && (
            <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">{business.description}</p>
          )}
        </header>

        {shopPhotos.length > 0 && (
          <section className="mb-8">
            <div className="grid grid-cols-4 gap-2">
              {shopPhotos.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.id} src={`/api/business-photos/${p.id}`} alt={p.caption ?? "Atelier"}
                  className="aspect-square w-full rounded-md border object-cover" loading="lazy" />
              ))}
            </div>
          </section>
        )}

        <OrderWizard
          slug={business.slug}
          initialProductId={prefill.p}
          products={[...services].sort((a, b) => Number(["nfc", "keychain"].includes(b.category)) - Number(["nfc", "keychain"].includes(a.category))).map((s) => ({
            id: s.id, name: s.name, description: s.description, category: s.category,
            price_cents: s.priceCents, lead_days: Math.max(1, Math.round(s.durationMinutes / 1440)),
            image_url: s.imageUrl,
            addons: s.addons.map((a) => ({ id: a.id, name: a.name, price_cents: a.priceCents })),
          }))}
          stripeConnected={business.stripeConnected}
          policy={business.cancellationPolicy}
          prefill={prefill}
        />

        {galleryPhotos.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-center text-lg font-semibold">Nos réalisations</h2>
            <div className="grid grid-cols-3 gap-2">
              {galleryPhotos.map((p) => (
                <figure key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/public-photos/${p.id}`} alt={p.caption ?? "Réalisation"}
                    className="aspect-square w-full rounded-md border object-cover" loading="lazy" />
                  <figcaption className="mt-0.5 text-center text-[11px] text-muted-foreground">
                    {p.kind === "before" ? "Avant" : p.kind === "after" ? "Après" : p.caption ?? ""}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <p className="mt-8 text-center text-xs text-muted-foreground">
          <Link href={`/b/${business.slug}/portail`} className="underline">Espace client</Link>
          {" · "}DetailDesk — distributeur officiel produits SHW 3DLAB
          {" · "}<Link href="/legal/confidentialite" className="underline">Confidentialité</Link>
        </p>
      </div>
    </main>
  );
}
