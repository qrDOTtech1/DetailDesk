import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatCents, formatDateTime } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, StatusBadge } from "@/components/ui";
import { CancelForm } from "./cancel-form";

export default async function CancelPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();

  const booking = await db.booking.findUnique({
    where: { publicCancelToken: token },
    include: { service: true, customer: true, business: true },
  });
  if (!booking) notFound();

  const settings = await db.businessSettings.findUnique({
    where: { businessId: booking.businessId }, select: { timezone: true },
  });
  const tz = settings?.timezone ?? "Europe/Paris";
  // annulable seulement tant que la fabrication n'a pas commencé
  const cancellable = booking.status === "pending";

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader><CardTitle>Ma commande</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="rounded-md border p-4">
            <p><strong>{booking.business.name}</strong> — {booking.quantity > 1 ? `${booking.quantity} × ` : ""}{booking.service.name}</p>
            {booking.personalization && <p className="text-muted-foreground">« {booking.personalization} »</p>}
            <p className="text-muted-foreground">{formatDateTime(booking.startsAt.toISOString(), tz)} · {formatCents(booking.totalPriceCents)}</p>
            <p className="mt-1"><StatusBadge status={booking.status} /></p>
            {booking.trackingNumber && <p className="mt-1">Suivi colis : <strong>{booking.trackingNumber}</strong></p>}
          </div>
          {booking.business.cancellationPolicy && <p className="text-xs text-muted-foreground">{booking.business.cancellationPolicy}</p>}
          {booking.depositPaid && (
            <p className="text-xs text-muted-foreground">
              Paiement déjà effectué : le remboursement éventuel est géré directement par l'atelier.
            </p>
          )}
          {cancellable
            ? <CancelForm token={token} />
            : <p className="text-muted-foreground">Cette commande ne peut plus être annulée en ligne (fabrication commencée ou terminée). Contacte l'atelier si besoin.</p>}
        </CardContent>
      </Card>
    </main>
  );
}
