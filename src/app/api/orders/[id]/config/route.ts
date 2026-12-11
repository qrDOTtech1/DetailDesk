import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/auth";

/** Réglages de la commande au format du moteur SHW 3DLAB (cartes_nfc.reglages) — réservé à l'atelier de la commande. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBusiness();
  const order = await db.booking.findFirst({
    where: { id, businessId: ctx.business.id },
    select: { id: true, configJson: true, quantity: true, deliveryMethod: true, createdAt: true,
      customer: { select: { fullName: true } }, service: { select: { name: true } } },
  });
  if (!order || !order.configJson) return NextResponse.json({ error: "not found" }, { status: 404 });

  const { _config, ...reglages } = order.configJson as Record<string, unknown>;
  void _config;
  const body = {
    commande: order.id, produit: order.service.name, client: order.customer.fullName,
    quantite: order.quantity, livraison: order.deliveryMethod, date: order.createdAt.toISOString(),
    reglages_3dlab: reglages,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="commande-nfc-${order.id.slice(0, 8)}.json"`,
    },
  });
}
