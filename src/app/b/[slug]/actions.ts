"use server";

import { db } from "@/lib/db";
import { publicOrderSchema } from "@/lib/validators";
import { stripe, appUrl } from "@/lib/stripe";
import { sendEmail } from "@/lib/mailer";
import { bookingConfirmationEmail, newBookingProEmail } from "@/lib/emails";
import { headers } from "next/headers";
import { rateLimit } from "@/lib/rate-limit";
import { legibilite, summarize, toEngineSettings } from "@/lib/nfc-catalog";
import { enqueueRender, renderHash } from "@/lib/nfc-render";

/**
 * Public ordering flow (boutique SHW 3DLAB). The end customer has no account,
 * so every query is scoped by the business resolved from the public slug —
 * never from a client-provided business id.
 */

async function getBusinessBySlug(slug: string) {
  return db.business.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true, name: true, slug: true, email: true, phone: true, address: true,
      logoUrl: true, stripeConnected: true, stripeAccountId: true,
    },
  });
}

/** Creates the order (+customer). Returns a Stripe checkout URL when online payment is possible. */
export async function createPublicOrder(slug: string, input: unknown) {
  const parsed = publicOrderSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = { ...parsed.data, customer_email: parsed.data.customer_email.toLowerCase() };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`order:${ip}`, 8, 3600_000) || !rateLimit(`order:${slug}`, 60, 3600_000)) {
    return { error: "Trop de commandes en peu de temps. Réessaie plus tard." };
  }

  const business = await getBusinessBySlug(slug);
  if (!business) return { error: "Boutique introuvable." };

  const service = await db.service.findFirst({
    where: { id: d.service_id, businessId: business.id, isActive: true },
  });
  if (!service) return { error: "Produit introuvable." };

  // produits configurables (cartes / porte-clés NFC) : config obligatoire, cohérente avec le produit
  const expectedObjet = service.category === "nfc" ? "carte" : service.category === "keychain" ? "porte_cle" : null;
  let configJson: (ReturnType<typeof toEngineSettings> & { _config: unknown; _renderHash: string }) | undefined;
  let personalization = d.personalization || null;
  if (expectedObjet) {
    if (!d.config) return { error: "Configure ta carte avant de commander." };
    if (d.config.objet !== expectedObjet) return { error: "Configuration incompatible avec ce produit." };
    const problems = legibilite(d.config);
    if (problems.length > 0) return { error: problems[0] };
    const engine = toEngineSettings(d.config);
    configJson = { ...engine, _config: d.config, _renderHash: renderHash(engine) };
    // le rendu photo EXACT de la commande part en file (le worker de l'atelier le calcule ; jamais bloquant)
    try { await enqueueRender(d.config); } catch (e) { console.error("[nfc] enqueue render failed", e); }
    personalization = summarize(d.config);
  }

  // options: must be active and belong to THIS product/business
  const addons = (d.addon_ids?.length ?? 0) > 0
    ? await db.serviceAddon.findMany({
        where: {
          id: { in: d.addon_ids! }, serviceId: service.id,
          businessId: business.id, isActive: true,
        },
      })
    : [];
  if (addons.length !== (d.addon_ids?.length ?? 0)) {
    return { error: "Option invalide, recharge la page." };
  }
  const unit = service.priceCents + addons.reduce((s, a) => s + a.priceCents, 0);
  const gross = unit * d.quantity;

  // promo code: active, in window, under usage limit — scoped to this business
  let promotion: { id: string; discountType: string; discountValue: number } | null = null;
  if (d.promo_code) {
    const code = d.promo_code.trim().toUpperCase();
    const promo = await db.promotion.findUnique({
      where: { businessId_code: { businessId: business.id, code } },
      include: { _count: { select: { redemptions: true } } },
    });
    const now = new Date();
    const valid = promo && promo.isActive
      && (!promo.startsAt || promo.startsAt <= now)
      && (!promo.endsAt || promo.endsAt >= now)
      && (!promo.usageLimit || promo._count.redemptions < promo.usageLimit);
    if (!valid) return { error: "Code promo invalide ou expiré." };
    promotion = promo;
  }
  const discount = promotion
    ? Math.min(gross, promotion.discountType === "fixed"
        ? promotion.discountValue
        : Math.round((gross * promotion.discountValue) / 100))
    : 0;
  const total = gross - discount;

  const now = new Date();
  const ready = new Date(now.getTime() + service.durationMinutes * 60_000);
  const payOnline = total > 0 && business.stripeConnected && Boolean(business.stripeAccountId);

  // upsert customer by email within this business
  const existing = await db.customer.findFirst({
    where: { businessId: business.id, email: d.customer_email },
  });
  const customer = existing
    ? await db.customer.update({
        where: { id: existing.id },
        data: { fullName: d.customer_name, phone: d.customer_phone || null },
      })
    : await db.customer.create({
        data: {
          businessId: business.id, fullName: d.customer_name,
          email: d.customer_email, phone: d.customer_phone || null,
        },
      });

  const order = await db.$transaction(async (tx) => {
    const created = await tx.booking.create({
      data: {
        businessId: business.id, serviceId: service.id, customerId: customer.id,
        status: "pending", startsAt: now, endsAt: ready,
        quantity: d.quantity, personalization,
        ...(configJson ? { configJson: configJson as object } : {}),
        deliveryMethod: d.delivery_method,
        shippingAddress: d.delivery_method === "ship" ? d.shipping_address!.trim() : null,
        totalPriceCents: total,
        depositAmountCents: payOnline ? total : 0,
        depositPaid: false,
        promotionId: promotion?.id ?? null, discountCents: discount,
        notes: d.notes || null,
      },
    });
    if (promotion) {
      await tx.promotionRedemption.create({
        data: { businessId: business.id, promotionId: promotion.id, bookingId: created.id },
      });
    }
    if (addons.length > 0) {
      // snapshot name+price so later option edits don't rewrite history
      await tx.bookingAddon.createMany({
        data: addons.map((a) => ({
          businessId: business.id, bookingId: created.id, name: a.name, priceCents: a.priceCents,
        })),
      });
    }
    await tx.bookingStatusHistory.create({
      data: { businessId: business.id, bookingId: created.id, oldStatus: null, newStatus: "pending" },
    });
    return created;
  });

  const trackUrl = appUrl(`/cancel/${order.publicCancelToken}`);
  const label = `${d.quantity > 1 ? `${d.quantity} × ` : ""}${service.name}`;

  // notify the maker — they must not have to poll their dashboard
  await sendEmail({
    type: "new_booking_pro", to: business.email,
    ...newBookingProEmail({
      customerName: d.customer_name, customerPhone: d.customer_phone || null,
      serviceName: label, startsAt: now.toISOString(), timezone: "Europe/Paris",
      totalCents: total, depositCents: payOnline ? total : 0, depositPaid: false,
      vehicle: [personalization ? `« ${personalization.slice(0, 90)} »` : null,
        d.delivery_method === "ship" ? "Expédition" : "Retrait"].filter(Boolean).join(" · "),
      dashboardUrl: appUrl(`/dashboard/bookings/${order.id}`),
    }),
    businessId: business.id, bookingId: order.id,
  });

  if (payOnline) {
    // Checkout Session on the CONNECTED account (money goes to the workshop).
    try {
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          customer_email: d.customer_email,
          line_items: [{
            price_data: {
              currency: "eur",
              product_data: { name: `${label} (${business.name})` },
              unit_amount: total,
            },
            quantity: 1,
          }],
          payment_intent_data: { metadata: { booking_id: order.id, business_id: business.id } },
          metadata: { booking_id: order.id, business_id: business.id },
          success_url: appUrl(`/b/${slug}/confirmed/${order.id}?paid=1`),
          cancel_url: appUrl(`/b/${slug}/confirmed/${order.id}?paid=0`),
        },
        { stripeAccount: business.stripeAccountId! }
      );
      await db.payment.create({
        data: {
          businessId: business.id, bookingId: order.id,
          stripeCheckoutSessionId: session.id,
          stripeConnectedAccountId: business.stripeAccountId,
          amountCents: total, currency: "eur", status: "pending",
        },
      });
      return { checkoutUrl: session.url, bookingId: order.id };
    } catch (e) {
      console.error("[stripe] checkout create failed", e);
      // Stripe failed mid-flow: keep the order, clear the phantom online payment.
      await db.booking.update({ where: { id: order.id }, data: { depositAmountCents: 0 } });
    }
  }

  // no online payment — order is received, pay at handover; confirm by email
  await sendEmail({
    type: "booking_confirmation", to: d.customer_email,
    ...bookingConfirmationEmail({
      businessName: business.name, customerName: d.customer_name, serviceName: label,
      startsAt: now.toISOString(), timezone: "Europe/Paris",
      totalCents: total, depositCents: 0, cancelUrl: trackUrl,
    }),
    businessId: business.id, bookingId: order.id,
  });
  return { bookingId: order.id };
}
