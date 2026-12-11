"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/auth";
import { db } from "@/lib/db";
import { stripe, appUrl } from "@/lib/stripe";
import { z } from "zod";
import { sendEmail } from "@/lib/mailer";
import { bookingCancelledEmail, orderStatusEmail } from "@/lib/emails";
import {
  serviceSchema, customerSchema,
  settingsSchema, businessSchema, bookingStatusSchema, addonSchema,
  promotionSchema,
} from "@/lib/validators";

type ActionState = { error?: string; success?: string } | null;

/* ─────────── SERVICES ─────────── */

export async function upsertService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const raw = Object.fromEntries(formData);
  const parsed = serviceSchema.safeParse({
    ...raw,
    deposit_required: raw.deposit_required === "on" || raw.deposit_required === "true",
    is_active: raw.is_active === "on" || raw.is_active === "true",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const id = formData.get("id") ? String(formData.get("id")) : null;
  const data = {
    name: parsed.data.name, description: parsed.data.description || null,
    category: parsed.data.category,
    imageUrl: parsed.data.image_url || null,
    priceCents: Math.round(parsed.data.price_euros * 100),
    durationMinutes: Math.max(1, parsed.data.lead_days) * 1440, depositRequired: parsed.data.deposit_required,
    depositType: parsed.data.deposit_type,
    // fixed deposits are entered in euros; percent stays a percentage
    depositValue: parsed.data.deposit_type === "fixed"
      ? Math.round(parsed.data.deposit_value * 100)
      : Math.round(parsed.data.deposit_value),
    rebookAfterDays: parsed.data.rebook_after_days > 0 ? parsed.data.rebook_after_days : null,
    isActive: parsed.data.is_active,
  };

  if (id) {
    await db.service.updateMany({ where: { id, businessId: ctx.business.id }, data });
  } else {
    await db.service.create({ data: { ...data, businessId: ctx.business.id } });
  }
  revalidatePath("/dashboard/services");
  return { success: "Produit enregistré." };
}

export async function deleteService(formData: FormData) {
  const ctx = await requireBusiness();
  await db.service.updateMany({
    where: { id: String(formData.get("id")), businessId: ctx.business.id },
    data: { isActive: false },
  });
  revalidatePath("/dashboard/services");
}

/* ─────────── PACK NFC (produits configurables SHW 3DLAB) ─────────── */

export async function createNfcStarterPack(): Promise<void> {
  const ctx = await requireBusiness();
  const existing = await db.service.count({
    where: { businessId: ctx.business.id, category: { in: ["nfc", "keychain"] } },
  });
  if (existing === 0) {
    const day = 1440;
    const nfc = await db.service.create({ data: {
      businessId: ctx.business.id, name: "Carte de visite NFC personnalisée", category: "nfc",
      description: "Carte imprimée en 3D avec puce NFC noyée : un contact du téléphone ouvre ton lien. Tu la configures et la visualises en direct.",
      priceCents: 2900, durationMinutes: 3 * day, depositType: "fixed", depositValue: 0, rebookAfterDays: 90,
    } });
    const key = await db.service.create({ data: {
      businessId: ctx.business.id, name: "Porte-clé NFC personnalisé", category: "keychain",
      description: "Porte-clé 3D avec puce NFC (10 formes au choix) : ton lien, ton nom, ton logo, en un geste.",
      priceCents: 1900, durationMinutes: 3 * day, depositType: "fixed", depositValue: 0, rebookAfterDays: 90,
    } });
    await db.serviceAddon.createMany({ data: [
      { businessId: ctx.business.id, serviceId: nfc.id, name: "Puce anti-métal Ø12", priceCents: 300 },
      { businessId: ctx.business.id, serviceId: nfc.id, name: "Finition 2 couleurs (AMS)", priceCents: 500 },
      { businessId: ctx.business.id, serviceId: key.id, name: "Finition 2 couleurs (AMS)", priceCents: 300 },
    ] });
  }
  revalidatePath("/dashboard/services");
}

/* ─────────── CUSTOMERS ─────────── */

export async function upsertCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = customerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const id = formData.get("id") ? String(formData.get("id")) : null;
  const data = {
    fullName: parsed.data.full_name,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
    notes: parsed.data.notes || null,
  };
  if (id) {
    await db.customer.updateMany({ where: { id, businessId: ctx.business.id }, data });
  } else {
    await db.customer.create({ data: { ...data, businessId: ctx.business.id } });
  }
  revalidatePath("/dashboard/customers");
  return { success: "Client enregistré." };
}

/* ─────────── BOOKINGS ─────────── */

// Allowed status transitions — terminal states cannot be reopened.
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "no_show", "cancelled"],
  completed: [], cancelled: [], no_show: [],
};

export async function updateBookingStatus(formData: FormData) {
  const ctx = await requireBusiness();
  const status = bookingStatusSchema.parse(String(formData.get("status")));
  const id = String(formData.get("id"));

  const booking = await db.booking.findFirst({
    where: { id, businessId: ctx.business.id },
    include: { service: true, customer: true },
  });
  if (!booking) return;
  if (!ALLOWED_TRANSITIONS[booking.status]?.includes(status)) return;

  const oldStatus = booking.status;
  await db.$transaction([
    db.booking.updateMany({ where: { id, businessId: ctx.business.id }, data: { status } }),
    db.bookingStatusHistory.create({
      data: {
        businessId: ctx.business.id, bookingId: id,
        oldStatus, newStatus: status, changedByProfileId: ctx.user.id,
      },
    }),
  ]);

  if (status === "cancelled" && booking.customer.email) {
    const settings = await db.businessSettings.findUnique({ where: { businessId: ctx.business.id } });
    const email = bookingCancelledEmail({
      businessName: ctx.business.name,
      customerName: booking.customer.fullName,
      serviceName: booking.service.name,
      startsAt: booking.startsAt.toISOString(),
      timezone: settings?.timezone ?? "Europe/Paris",
      totalCents: booking.totalPriceCents,
      depositCents: booking.depositAmountCents,
    });
    await sendEmail({
      type: "booking_cancelled", to: booking.customer.email, ...email,
      businessId: ctx.business.id, bookingId: booking.id,
    });
  }
  if ((status === "confirmed" || status === "completed") && booking.customer.email) {
    const email = orderStatusEmail({
      businessName: ctx.business.name, customerName: booking.customer.fullName,
      serviceName: booking.service.name, status,
      trackUrl: appUrl(`/cancel/${booking.publicCancelToken}`),
      tracking: booking.trackingNumber, delivery: booking.deliveryMethod,
    });
    await sendEmail({
      type: "booking_confirmation", to: booking.customer.email, ...email,
      businessId: ctx.business.id, bookingId: booking.id,
    });
  }
  revalidatePath("/dashboard/bookings");
  revalidatePath(`/dashboard/bookings/${id}`);
}

/* ─────────── MANUAL ORDER + TRACKING ─────────── */

const manualOrderSchema = z.object({
  service_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(500),
  customer_id: z.string().uuid().optional().or(z.literal("")),
  customer_name: z.string().max(100).optional().or(z.literal("")),
  customer_email: z.string().email().optional().or(z.literal("")),
  customer_phone: z.string().max(30).optional().or(z.literal("")),
  personalization: z.string().max(500).optional().or(z.literal("")),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

/** Commande saisie à la main (téléphone, Instagram, salon…) : directement en fabrication. */
export async function createManualBooking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = manualOrderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const service = await db.service.findFirst({
    where: { id: d.service_id, businessId: ctx.business.id },
  });
  if (!service) return { error: "Produit introuvable." };

  let customerId: string;
  if (d.customer_id) {
    const existing = await db.customer.findFirst({
      where: { id: d.customer_id, businessId: ctx.business.id },
    });
    if (!existing) return { error: "Client introuvable." };
    customerId = existing.id;
  } else {
    if (!d.customer_name) return { error: "Indique le nom du client." };
    const email = d.customer_email?.toLowerCase() || null;
    const match = email
      ? await db.customer.findFirst({ where: { businessId: ctx.business.id, email } })
      : null;
    customerId = match?.id ?? (await db.customer.create({
      data: {
        businessId: ctx.business.id, fullName: d.customer_name,
        email, phone: d.customer_phone || null,
      },
    })).id;
  }

  const now = new Date();
  const booking = await db.$transaction(async (tx) => {
    const created = await tx.booking.create({
      data: {
        businessId: ctx.business.id, serviceId: service.id, customerId,
        status: "confirmed", startsAt: now,
        endsAt: new Date(now.getTime() + service.durationMinutes * 60_000),
        quantity: d.quantity, personalization: d.personalization || null,
        totalPriceCents: service.priceCents * d.quantity, notes: d.notes || null,
      },
    });
    await tx.bookingStatusHistory.create({
      data: {
        businessId: ctx.business.id, bookingId: created.id,
        oldStatus: null, newStatus: "confirmed", changedByProfileId: ctx.user.id,
      },
    });
    return created;
  });
  revalidatePath("/dashboard/bookings");
  redirect(`/dashboard/bookings/${booking.id}`);
}

export async function updateOrderTracking(formData: FormData) {
  const ctx = await requireBusiness();
  const tracking = String(formData.get("tracking_number") ?? "").trim().slice(0, 120);
  const id = String(formData.get("id"));
  await db.booking.updateMany({
    where: { id, businessId: ctx.business.id },
    data: { trackingNumber: tracking || null },
  });
  revalidatePath(`/dashboard/bookings/${id}`);
}

/* ─────────── SETTINGS ─────────── */

export async function updateBusiness(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = businessSchema.omit({ slug: true }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  await db.business.update({
    where: { id: ctx.business.id },
    data: {
      name: parsed.data.name, email: parsed.data.email,
      phone: parsed.data.phone || null, address: parsed.data.address || null,
      businessType: parsed.data.business_type, logoUrl: parsed.data.logo_url || null,
      cancellationPolicy: parsed.data.cancellation_policy || null,
    },
  });
  revalidatePath("/dashboard/settings");
  return { success: "Business mis à jour." };
}

export async function updateSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const raw = Object.fromEntries(formData);
  const parsed = settingsSchema.safeParse({
    ...raw,
    show_public_gallery: raw.show_public_gallery === "on" || raw.show_public_gallery === "true",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  await db.businessSettings.upsert({
    where: { businessId: ctx.business.id },
    create: {
      businessId: ctx.business.id, timezone: parsed.data.timezone,
      reminderHoursBefore: parsed.data.reminder_hours_before,
      bookingNoticeHours: parsed.data.booking_notice_hours,
      bufferMinutes: parsed.data.buffer_minutes,
      confirmationMessage: parsed.data.confirmation_message || null,
      reminderMessage: parsed.data.reminder_message || null,
      googleReviewUrl: parsed.data.google_review_url || null,
      showPublicGallery: parsed.data.show_public_gallery,
    },
    update: {
      timezone: parsed.data.timezone,
      reminderHoursBefore: parsed.data.reminder_hours_before,
      bookingNoticeHours: parsed.data.booking_notice_hours,
      bufferMinutes: parsed.data.buffer_minutes,
      confirmationMessage: parsed.data.confirmation_message || null,
      reminderMessage: parsed.data.reminder_message || null,
      googleReviewUrl: parsed.data.google_review_url || null,
      showPublicGallery: parsed.data.show_public_gallery,
    },
  });
  revalidatePath("/dashboard/settings");
  return { success: "Réglages enregistrés." };
}

/* ─────────── ADD-ONS ─────────── */

export async function upsertAddon(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = addonSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // the addon's service must belong to this business
  const service = await db.service.findFirst({
    where: { id: parsed.data.service_id, businessId: ctx.business.id },
  });
  if (!service) return { error: "Service introuvable." };

  const id = formData.get("id") ? String(formData.get("id")) : null;
  const data = {
    name: parsed.data.name,
    priceCents: Math.round(parsed.data.price_euros * 100),
  };
  if (id) {
    await db.serviceAddon.updateMany({ where: { id, businessId: ctx.business.id }, data });
  } else {
    await db.serviceAddon.create({
      data: { ...data, businessId: ctx.business.id, serviceId: service.id },
    });
  }
  revalidatePath("/dashboard/services");
  return { success: "Option enregistrée." };
}

export async function deleteAddon(formData: FormData) {
  const ctx = await requireBusiness();
  await db.serviceAddon.updateMany({
    where: { id: String(formData.get("id")), businessId: ctx.business.id },
    data: { isActive: false },
  });
  revalidatePath("/dashboard/services");
}

/* ─────────── PHOTOS AVANT/APRÈS ─────────── */

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

export async function uploadBookingPhoto(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const bookingId = String(formData.get("booking_id"));
  const kindRaw = String(formData.get("kind"));
  const kind = kindRaw === "after" ? "after" as const : kindRaw === "general" ? "general" as const : "before" as const;
  const caption = String(formData.get("caption") ?? "").slice(0, 120) || null;
  const file = formData.get("photo");

  if (!(file instanceof File) || file.size === 0) return { error: "Choisis une photo." };
  if (file.size > MAX_PHOTO_BYTES) return { error: "Photo trop lourde (max 2 Mo)." };
  if (!ALLOWED_MIME.includes(file.type)) return { error: "Format non supporté (JPEG, PNG ou WebP)." };

  const booking = await db.booking.findFirst({
    where: { id: bookingId, businessId: ctx.business.id },
    select: { id: true, customerId: true, vehicleId: true },
  });
  if (!booking) return { error: "Commande introuvable." };

  const count = await db.bookingPhoto.count({ where: { bookingId, businessId: ctx.business.id } });
  if (count >= 12) return { error: "Maximum 12 photos par commande." };

  const bytes = Buffer.from(await file.arrayBuffer());
  await db.bookingPhoto.create({
    data: {
      businessId: ctx.business.id, bookingId, kind, caption,
      customerId: booking.customerId, vehicleId: booking.vehicleId,
      mime: file.type, data: bytes,
    },
  });
  revalidatePath(`/dashboard/bookings/${bookingId}`);
  return { success: "Photo ajoutée." };
}

export async function deleteBookingPhoto(formData: FormData) {
  const ctx = await requireBusiness();
  const id = String(formData.get("id"));
  const photo = await db.bookingPhoto.findFirst({
    where: { id, businessId: ctx.business.id }, select: { bookingId: true },
  });
  if (!photo) return;
  await db.bookingPhoto.deleteMany({ where: { id, businessId: ctx.business.id } });
  revalidatePath(`/dashboard/bookings/${photo.bookingId}`);
}

/* ─────────── PHOTO SHARING ─────────── */

/** Marks a photo shareable + publicly visible (still gated by customer consent). */
export async function togglePhotoShare(formData: FormData) {
  const ctx = await requireBusiness();
  const id = String(formData.get("id"));
  const photo = await db.bookingPhoto.findFirst({
    where: { id, businessId: ctx.business.id }, select: { isShareable: true, bookingId: true },
  });
  if (!photo) return;
  const share = !photo.isShareable;
  await db.bookingPhoto.updateMany({
    where: { id, businessId: ctx.business.id },
    data: { isShareable: share, isPublicVisible: share },
  });
  if (photo.bookingId) revalidatePath(`/dashboard/bookings/${photo.bookingId}`);
  revalidatePath("/dashboard/customers");
}

/* ─────────── CUSTOMER: VIP + CONSENT ─────────── */

export async function toggleCustomerVip(formData: FormData) {
  const ctx = await requireBusiness();
  const id = String(formData.get("id"));
  const customer = await db.customer.findFirst({
    where: { id, businessId: ctx.business.id }, select: { isVip: true },
  });
  if (!customer) return;
  await db.customer.updateMany({
    where: { id, businessId: ctx.business.id }, data: { isVip: !customer.isVip },
  });
  revalidatePath(`/dashboard/customers/${id}`);
}

/** Pro records a consent given verbally / in person. */
export async function setCustomerConsent(formData: FormData) {
  const ctx = await requireBusiness();
  const customerId = String(formData.get("customer_id"));
  const granted = String(formData.get("granted")) === "true";

  const customer = await db.customer.findFirst({
    where: { id: customerId, businessId: ctx.business.id }, select: { id: true },
  });
  if (!customer) return;

  await db.customerConsent.upsert({
    where: { customerId_consentType: { customerId, consentType: "public_photos" } },
    create: {
      businessId: ctx.business.id, customerId, consentType: "public_photos",
      granted, grantedAt: granted ? new Date() : null,
      revokedAt: granted ? null : new Date(), source: "pro_dashboard",
    },
    update: {
      granted, grantedAt: granted ? new Date() : undefined,
      revokedAt: granted ? null : new Date(), source: "pro_dashboard",
    },
  });
  revalidatePath(`/dashboard/customers/${customerId}`);
}

/* ─────────── PROMOTIONS ─────────── */

export async function upsertPromotion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = promotionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const code = d.code.toUpperCase();
  const existing = await db.promotion.findUnique({
    where: { businessId_code: { businessId: ctx.business.id, code } },
  });
  if (existing) return { error: "Ce code existe déjà." };

  await db.promotion.create({
    data: {
      businessId: ctx.business.id, code,
      label: d.label || null,
      discountType: d.discount_type,
      discountValue: d.discount_type === "fixed" ? Math.round(d.discount_value * 100) : Math.round(d.discount_value),
      endsAt: d.ends_at ? new Date(d.ends_at) : null,
      usageLimit: d.usage_limit > 0 ? d.usage_limit : null,
    },
  });
  revalidatePath("/dashboard/settings");
  return { success: "Promo créée." };
}

export async function togglePromotion(formData: FormData) {
  const ctx = await requireBusiness();
  const id = String(formData.get("id"));
  const promo = await db.promotion.findFirst({
    where: { id, businessId: ctx.business.id }, select: { isActive: true },
  });
  if (!promo) return;
  await db.promotion.updateMany({
    where: { id, businessId: ctx.business.id }, data: { isActive: !promo.isActive },
  });
  revalidatePath("/dashboard/settings");
}

/* ─────────── SMS ─────────── */

export async function toggleSmsReminders() {
  const ctx = await requireBusiness();
  const settings = await db.businessSettings.findUnique({ where: { businessId: ctx.business.id } });
  await db.businessSettings.upsert({
    where: { businessId: ctx.business.id },
    create: { businessId: ctx.business.id, smsRemindersEnabled: true },
    update: { smsRemindersEnabled: !settings?.smsRemindersEnabled },
  });
  revalidatePath("/dashboard/settings");
}

/* ─────────── STRIPE CONNECT ─────────── */

export async function connectStripe() {
  const ctx = await requireBusiness();
  if (ctx.role !== "owner") return;

  let accountId = ctx.business.stripe_account_id;
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: "express",
      email: ctx.business.email,
      business_profile: { name: ctx.business.name },
      metadata: { business_id: ctx.business.id },
    });
    accountId = account.id;
    await db.business.update({ where: { id: ctx.business.id }, data: { stripeAccountId: accountId } });
  }

  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: appUrl("/dashboard/settings?stripe=refresh"),
    return_url: appUrl("/dashboard/settings?stripe=return"),
    type: "account_onboarding",
  });
  redirect(link.url);
}

/* ─────────── BUSINESS PROFILE (photos + description) ─────────── */

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_COVER_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"];

const businessProfileSchema = z.object({
  description: z.string().max(2000).optional().or(z.literal("")),
  siret: z.string().max(20).optional().or(z.literal("")),
  vat_number: z.string().max(30).optional().or(z.literal("")),
});

export async function updateBusinessProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const parsed = businessProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.business.update({
    where: { id: ctx.business.id },
    data: {
      description: parsed.data.description || null,
      siret: parsed.data.siret || null,
      vatNumber: parsed.data.vat_number || null,
    },
  });
  revalidatePath("/dashboard/settings");
  return { success: "Profil enregistré." };
}

/** Uploads a logo or cover photo — only one active at a time per kind. */
export async function uploadBusinessBrandPhoto(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const kind = String(formData.get("kind")) === "cover" ? "cover" as const : "logo" as const;
  const file = formData.get("photo");
  const maxBytes = kind === "cover" ? MAX_COVER_BYTES : MAX_LOGO_BYTES;

  if (!(file instanceof File) || file.size === 0) return { error: "Choisis une image." };
  if (file.size > maxBytes) return { error: `Image trop lourde (max ${maxBytes / 1024 / 1024} Mo).` };
  if (!ALLOWED_IMAGE_MIME.includes(file.type)) return { error: "Format non supporté (JPEG, PNG ou WebP)." };

  const bytes = Buffer.from(await file.arrayBuffer());
  await db.$transaction(async (tx) => {
    await tx.businessPhoto.deleteMany({ where: { businessId: ctx.business.id, kind } });
    const photo = await tx.businessPhoto.create({
      data: { businessId: ctx.business.id, kind, mime: file.type, data: bytes },
    });
    await tx.business.update({
      where: { id: ctx.business.id },
      data: kind === "cover"
        ? { coverPhotoUrl: `/api/business-photos/${photo.id}` }
        : { logoUrl: `/api/business-photos/${photo.id}` },
    });
  });

  revalidatePath("/dashboard/settings");
  return { success: kind === "cover" ? "Photo de couverture mise à jour." : "Logo mis à jour." };
}

export async function uploadGalleryPhoto(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  const file = formData.get("photo");
  const caption = String(formData.get("caption") ?? "").slice(0, 120) || null;

  if (!(file instanceof File) || file.size === 0) return { error: "Choisis une image." };
  if (file.size > MAX_COVER_BYTES) return { error: "Image trop lourde (max 5 Mo)." };
  if (!ALLOWED_IMAGE_MIME.includes(file.type)) return { error: "Format non supporté (JPEG, PNG ou WebP)." };

  const count = await db.businessPhoto.count({ where: { businessId: ctx.business.id, kind: "gallery" } });
  if (count >= 20) return { error: "Maximum 20 photos dans la galerie de l'atelier." };

  const bytes = Buffer.from(await file.arrayBuffer());
  await db.businessPhoto.create({
    data: { businessId: ctx.business.id, kind: "gallery", caption, mime: file.type, data: bytes },
  });
  revalidatePath("/dashboard/settings");
  return { success: "Photo ajoutée à la galerie." };
}

export async function deleteBusinessPhoto(formData: FormData) {
  const ctx = await requireBusiness();
  const id = String(formData.get("id"));
  const photo = await db.businessPhoto.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!photo) return;
  await db.businessPhoto.deleteMany({ where: { id, businessId: ctx.business.id } });
  if (photo.kind === "logo") {
    await db.business.update({ where: { id: ctx.business.id }, data: { logoUrl: null } });
  } else if (photo.kind === "cover") {
    await db.business.update({ where: { id: ctx.business.id }, data: { coverPhotoUrl: null } });
  }
  revalidatePath("/dashboard/settings");
}

/* ─────────── REFUND ─────────── */

/** Refunds the deposit of a booking on the PRO's connected account. */
export async function refundDeposit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireBusiness();
  if (ctx.role !== "owner") return { error: "Réservé au propriétaire." };
  const bookingId = String(formData.get("booking_id"));

  const payment = await db.payment.findFirst({
    where: { bookingId, businessId: ctx.business.id, status: "succeeded" },
    orderBy: { createdAt: "desc" },
  });
  if (!payment?.stripePaymentIntentId || !payment.stripeConnectedAccountId) {
    return { error: "Aucun paiement remboursable trouvé." };
  }

  try {
    await stripe.refunds.create(
      { payment_intent: payment.stripePaymentIntentId },
      { stripeAccount: payment.stripeConnectedAccountId }
    );
  } catch (e) {
    return { error: "Remboursement Stripe échoué : " + (e instanceof Error ? e.message : "inconnu") };
  }

  await db.payment.update({ where: { id: payment.id }, data: { status: "refunded" } });
  revalidatePath(`/dashboard/bookings/${bookingId}`);
  return { success: "Paiement remboursé. Le client le verra sous 5 à 10 jours sur son relevé." };
}

/* ─────────── SUBSCRIPTION (platform billing, 29€/mois) ─────────── */

/** Starts the DetailDesk Pro subscription via Stripe Checkout (14-day trial). */
export async function startSubscription() {
  const ctx = await requireBusiness();
  if (ctx.role !== "owner") return;
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) throw new Error("STRIPE_PRICE_ID is not set");

  const business = await db.business.findUnique({ where: { id: ctx.business.id } });
  let customerId = business?.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: ctx.business.email, name: ctx.business.name,
      metadata: { business_id: ctx.business.id },
    });
    customerId = customer.id;
    await db.business.update({ where: { id: ctx.business.id }, data: { stripeCustomerId: customerId } });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      trial_period_days: 14,
      metadata: { business_id: ctx.business.id },
    },
    success_url: appUrl("/dashboard/settings?billing=success"),
    cancel_url: appUrl("/dashboard/settings?billing=cancel"),
  });
  redirect(session.url!);
}

/** Opens the Stripe customer portal (invoices, card, cancel). */
export async function openBillingPortal() {
  const ctx = await requireBusiness();
  const business = await db.business.findUnique({ where: { id: ctx.business.id } });
  if (!business?.stripeCustomerId) return;
  const session = await stripe.billingPortal.sessions.create({
    customer: business.stripeCustomerId,
    return_url: appUrl("/dashboard/settings"),
  });
  redirect(session.url);
}

/** Re-checks the connected account status (called on return from Stripe onboarding). */
export async function refreshStripeStatus() {
  const ctx = await requireBusiness();
  if (!ctx.business.stripe_account_id) return;
  const account = await stripe.accounts.retrieve(ctx.business.stripe_account_id);
  const connected = Boolean(account.charges_enabled);
  await db.business.update({ where: { id: ctx.business.id }, data: { stripeConnected: connected } });
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
}
