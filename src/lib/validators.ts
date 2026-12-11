import { z } from "zod";
import { nfcConfigSchema } from "@/lib/nfc-catalog";

export const businessSchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(3).max(50).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug invalide (minuscules, chiffres, tirets)"),
  email: z.string().email(),
  phone: z.string().max(30).optional().or(z.literal("")),
  address: z.string().max(200).optional().or(z.literal("")),
  business_type: z.enum(["studio", "mobile", "both"]),
  logo_url: z.string().url().optional().or(z.literal("")),
  cancellation_policy: z.string().max(1000).optional().or(z.literal("")),
});

export const serviceSchema = z.object({
  name: z.string().min(2, "Nom trop court").max(100),
  description: z.string().max(1000).optional().or(z.literal("")),
  category: z.enum(["nfc", "keychain", "bookmark", "token_clip", "custom", "other", "interior", "exterior", "polish", "ceramic", "restoration"]),
  // prices are entered in EUROS in the UI, converted to cents server-side
  price_euros: z.coerce.number().min(0, "Prix invalide").max(100_000),
  // délai de fabrication, saisi en JOURS (stocké en minutes dans duration_minutes)
  lead_days: z.coerce.number().int().min(0).max(120),
  deposit_required: z.coerce.boolean(),
  deposit_type: z.enum(["fixed", "percent"]),
  deposit_value: z.coerce.number().min(0).max(100_000), // euros (fixed) or % (percent)
  rebook_after_days: z.coerce.number().int().min(0).max(365), // 0 = disabled
  image_url: z.string().url("URL d'image invalide").optional().or(z.literal("")),
  is_active: z.coerce.boolean(),
}).refine((s) => s.deposit_type !== "percent" || s.deposit_value <= 100, {
  message: "Un acompte en % ne peut pas dépasser 100",
  path: ["deposit_value"],
});

export const customerSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(30).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export const settingsSchema = z.object({
  timezone: z.string().min(1).max(60),
  reminder_hours_before: z.coerce.number().int().min(1).max(168),
  booking_notice_hours: z.coerce.number().int().min(0).max(720),
  buffer_minutes: z.coerce.number().int().min(0).max(240),
  confirmation_message: z.string().max(1000).optional().or(z.literal("")),
  reminder_message: z.string().max(1000).optional().or(z.literal("")),
  google_review_url: z.string().url("URL invalide").optional().or(z.literal("")),
  show_public_gallery: z.coerce.boolean(),
});

export const addonSchema = z.object({
  service_id: z.string().uuid(),
  name: z.string().min(2, "Nom trop court").max(80),
  price_euros: z.coerce.number().min(0).max(10_000),
});

export const publicOrderSchema = z.object({
  service_id: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(500),
  customer_name: z.string().min(2).max(100),
  customer_email: z.string().email(),
  customer_phone: z.string().max(30).optional().or(z.literal("")),
  personalization: z.string().max(500).optional().or(z.literal("")),
  config: nfcConfigSchema.optional(),
  delivery_method: z.enum(["pickup", "ship"]),
  shipping_address: z.string().max(300).optional().or(z.literal("")),
  notes: z.string().max(1000).optional().or(z.literal("")),
  addon_ids: z.array(z.string().uuid()).max(10).optional(),
  promo_code: z.string().max(40).optional().or(z.literal("")),
}).refine((o) => o.delivery_method !== "ship" || (o.shipping_address ?? "").trim().length >= 8, {
  message: "Indique ton adresse de livraison", path: ["shipping_address"],
});

export const promotionSchema = z.object({
  code: z.string().min(3, "Code trop court").max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Lettres, chiffres, tirets uniquement"),
  label: z.string().max(80).optional().or(z.literal("")),
  discount_type: z.enum(["fixed", "percent"]),
  discount_value: z.coerce.number().min(0.01).max(100_000), // euros or %
  ends_at: z.string().optional().or(z.literal("")),
  usage_limit: z.coerce.number().int().min(0).max(100_000), // 0 = unlimited
}).refine((p) => p.discount_type !== "percent" || p.discount_value <= 100, {
  message: "Une remise en % ne peut pas dépasser 100", path: ["discount_value"],
});

export const bookingStatusSchema = z.enum(["pending", "confirmed", "cancelled", "completed", "no_show"]);
