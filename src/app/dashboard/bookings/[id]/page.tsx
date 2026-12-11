import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateBookingStatus, updateOrderTracking } from "../../actions";
import { formatCents, formatDateTime } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, StatusBadge } from "@/components/ui";
import { PhotoPanel } from "./photo-panel";
import { RefundButton } from "./refund-button";
import { NfcPreview } from "@/components/nfc-preview";
import { nfcConfigSchema } from "@/lib/nfc-catalog";

/** La commande stocke le réglage moteur + la config d'origine (_config) pour ré-afficher l'aperçu. */
function rebuildCfg(j: Record<string, unknown>) {
  return (j._config as Record<string, unknown>) ?? {};
}

const transitions: Record<string, [string, string][]> = {
  pending: [["confirmed", "Lancer la fabrication"], ["cancelled", "Annuler"]],
  confirmed: [["completed", "Prête / expédiée"], ["no_show", "Retournée"], ["cancelled", "Annuler"]],
  completed: [], cancelled: [], no_show: [],
};

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBusiness();

  const booking = await db.booking.findFirst({
    where: { id, businessId: ctx.business.id },
    include: {
      service: true, customer: true,
      bookingAddons: true,
      photos: { select: { id: true, kind: true, isShareable: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!booking) notFound();

  const consent = await db.customerConsent.findUnique({
    where: { customerId_consentType: { customerId: booking.customerId, consentType: "public_photos" } },
  });

  const [settings, history, payments] = await Promise.all([
    db.businessSettings.findUnique({ where: { businessId: ctx.business.id }, select: { timezone: true } }),
    db.bookingStatusHistory.findMany({ where: { bookingId: id }, orderBy: { changedAt: "desc" } }),
    db.payment.findMany({ where: { bookingId: id }, orderBy: { createdAt: "desc" } }),
  ]);
  const tz = settings?.timezone ?? "Europe/Paris";
  const renderHash = (booking.configJson as Record<string, unknown> | null)?._renderHash as string | undefined;
  const render = renderHash
    ? await db.nfcRender.findUnique({ where: { hash: renderHash }, select: { status: true } })
    : null;
  const nfc = nfcConfigSchema.safeParse(booking.configJson ? { ...(booking.configJson as object), ...rebuildCfg(booking.configJson as Record<string, unknown>) } : null);

  return (
    <div className="space-y-6">
      <Link href="/dashboard/bookings" className="text-sm text-muted-foreground hover:underline">← Commandes</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{booking.quantity > 1 ? `${booking.quantity} × ` : ""}{booking.service.name} — {booking.customer.fullName}</h1>
        <StatusBadge status={booking.status} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(transitions[booking.status] ?? []).map(([status, label]) => (
          <form key={status} action={updateBookingStatus}>
            <input type="hidden" name="id" value={booking.id} />
            <input type="hidden" name="status" value={status} />
            <Button type="submit" variant={status === "cancelled" ? "destructive" : "default"} size="sm">{label}</Button>
          </form>
        ))}
        {booking.status === "completed" && (
          <Link href={`/dashboard/invoices/new?booking_id=${booking.id}`}>
            <Button variant="outline" size="sm">Facturer</Button>
          </Link>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Détails</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><span className="text-muted-foreground">Commandée le :</span> {formatDateTime(booking.startsAt.toISOString(), tz)}</p>
            <p><span className="text-muted-foreground">Prête vers le :</span> {formatDateTime(booking.endsAt.toISOString(), tz)}</p>
            <p><span className="text-muted-foreground">Quantité :</span> {booking.quantity}</p>
            {booking.personalization && (
              <p className="rounded-md bg-primary/10 p-2"><span className="text-muted-foreground">Personnalisation :</span> <strong>{booking.personalization}</strong></p>
            )}
            <p><span className="text-muted-foreground">Total :</span> {formatCents(booking.totalPriceCents)}</p>
            {booking.bookingAddons.length > 0 && (
              <p>
                <span className="text-muted-foreground">Options :</span>{" "}
                {booking.bookingAddons.map((a) => `${a.name} (+${formatCents(a.priceCents)})`).join(", ")}
              </p>
            )}
            <p>
              <span className="text-muted-foreground">Paiement en ligne :</span> {formatCents(booking.depositAmountCents)}{" "}
              {booking.depositAmountCents > 0 && (
                <Badge variant={booking.depositPaid ? "success" : "warning"}>{booking.depositPaid ? "payé" : "non payé"}</Badge>
              )}
            </p>
            {booking.notes && <p><span className="text-muted-foreground">Notes :</span> {booking.notes}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Client & livraison</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <Link href={`/dashboard/customers/${booking.customer.id}`} className="font-medium hover:underline">
                {booking.customer.fullName}
              </Link><br />
              <span className="text-muted-foreground">{[booking.customer.email, booking.customer.phone].filter(Boolean).join(" · ")}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Mode :</span>{" "}
              {booking.deliveryMethod === "ship" ? "Expédition" : "Retrait à l'atelier"}
              {booking.shippingAddress && <><br /><span className="whitespace-pre-line">{booking.shippingAddress}</span></>}
            </p>
            {booking.deliveryMethod === "ship" && (
              <form action={updateOrderTracking} className="flex gap-2">
                <input type="hidden" name="id" value={booking.id} />
                <input name="tracking_number" defaultValue={booking.trackingNumber ?? ""}
                  placeholder="N° de suivi colis"
                  className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs" />
                <Button type="submit" size="sm" variant="outline">OK</Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Paiements & historique</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between rounded-md border p-2">
                <span>{formatCents(p.amountCents)}</span>
                <StatusBadge status={p.status} />
              </div>
            ))}
            {["cancelled", "no_show"].includes(booking.status) && payments.some((p) => p.status === "succeeded") && (
              <RefundButton bookingId={booking.id} />
            )}
            {history.map((h) => (
              <p key={h.id} className="text-xs text-muted-foreground">
                {formatDateTime(h.changedAt.toISOString(), tz)} : {h.oldStatus ?? "—"} → {h.newStatus}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      {nfc.success && (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Configuration NFC (prête pour 3DLAB)</CardTitle>
            <a href={`/api/orders/${booking.id}/config`}>
              <Button variant="outline" size="sm">Télécharger les réglages .json</Button>
            </a>
          </CardHeader>
          <CardContent className="space-y-4">
            {render?.status === "done" && renderHash ? (
              <div className="grid gap-2 sm:grid-cols-3">
                {(["trois_quarts", "face", "dessus"] as const).map((v) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={v} src={`/api/nfc/render/${renderHash}/${v}`} alt={`Rendu ${v}`}
                    className="aspect-[4/3] w-full rounded-md border object-cover" loading="lazy" />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Rendu photo exact {render ? "en attente du worker 3DLAB de l'atelier (statut : " + render.status + ")" : "non demandé"}.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div><p className="mb-1 text-xs text-muted-foreground">Aperçu rapide — recto</p><NfcPreview cfg={nfc.data} face="recto" /></div>
              <div><p className="mb-1 text-xs text-muted-foreground">Aperçu rapide — verso</p><NfcPreview cfg={nfc.data} face="verso" /></div>
            </div>
          </CardContent>
        </Card>
      )}

      <PhotoPanel bookingId={booking.id} consentGranted={Boolean(consent?.granted)}
        photos={booking.photos.map((p) => ({ id: p.id, kind: p.kind, isShareable: p.isShareable }))} />
    </div>
  );
}
