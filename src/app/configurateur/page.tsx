import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Raccourci public : ouvre le configurateur NFC du premier atelier qui vend des cartes / porte-clés NFC. */
export default async function ConfigurateurPage({ searchParams }: { searchParams: Promise<{ objet?: string }> }) {
  const { objet } = await searchParams;
  const category = objet === "porte_cle" ? "keychain" : "nfc";
  const product = await db.service.findFirst({
    where: { isActive: true, category, business: { isActive: true, isTest: false } },
    orderBy: { createdAt: "asc" },
    select: { id: true, business: { select: { slug: true } } },
  });
  if (product) redirect(`/b/${product.business.slug}?p=${product.id}#configurateur`);

  return (
    <main className="flex min-h-screen items-center justify-center p-4 text-center">
      <div>
        <h1 className="text-2xl font-bold">Le configurateur NFC arrive bientôt</h1>
        <p className="mt-2 text-muted-foreground">Les premières cartes et porte-clés NFC seront disponibles très vite.</p>
        <Link href="/" className="mt-4 inline-block underline">← Retour à la boutique</Link>
      </div>
    </main>
  );
}
