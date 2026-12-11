import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

/**
 * Pack NFC : carte et porte-clé configurables (rendu moteur SHW 3DLAB). Idempotent par atelier :
 * ne crée rien si l'atelier a déjà un produit NFC.
 */
export async function ensureNfcPack(businessId: string) {
  const existing = await db.service.count({
    where: { businessId, category: { in: ["nfc", "keychain"] } },
  });
  if (existing > 0) return false;
  const day = 1440;
  const nfc = await db.service.create({ data: {
    businessId, name: "Carte de visite NFC personnalisée", category: "nfc",
    description: "Carte imprimée en 3D avec puce NFC noyée : un contact du téléphone ouvre ton lien. Tu la configures et la visualises en direct.",
    priceCents: 2900, durationMinutes: 3 * day, depositType: "fixed", depositValue: 0, rebookAfterDays: 90,
  } });
  const key = await db.service.create({ data: {
    businessId, name: "Porte-clé NFC personnalisé", category: "keychain",
    description: "Porte-clé 3D avec puce NFC (9 formes au choix) : ton lien, ton nom, ton logo, en un geste.",
    priceCents: 1900, durationMinutes: 3 * day, depositType: "fixed", depositValue: 0, rebookAfterDays: 90,
  } });
  await db.serviceAddon.createMany({ data: [
    { businessId, serviceId: nfc.id, name: "Puce anti-métal Ø12", priceCents: 300 },
    { businessId, serviceId: nfc.id, name: "Finition 2 couleurs (AMS)", priceCents: 500 },
    { businessId, serviceId: key.id, name: "Finition 2 couleurs (AMS)", priceCents: 300 },
  ] });
  return true;
}

/**
 * Amorçage de la boutique au démarrage (idempotent) : l'atelier SHW existe d'office, avec son pack NFC, et le
 * compte admin vient des variables d'environnement (ADMIN_EMAIL / ADMIN_PASSWORD) — aucune inscription publique.
 *
 * Variables : ADMIN_EMAIL, ADMIN_PASSWORD (min. 8 car.), SHOP_NAME (défaut « SHW 3DLAB »), SHOP_SLUG
 * (défaut « shw-3dlab »), SHOP_EMAIL (défaut ADMIN_EMAIL).
 */
export async function bootstrapShop() {
  const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.SHOP_NAME?.trim() || "SHW 3DLAB";
  const slug = process.env.SHOP_SLUG?.trim() || "shw-3dlab";
  const shopEmail = (process.env.SHOP_EMAIL ?? adminEmail).trim().toLowerCase();

  // 1. L'atelier (créé une fois ; jamais écrasé ensuite : les réglages du dashboard font foi)
  let business = await db.business.findUnique({ where: { slug } });
  if (!business) {
    if (!shopEmail) {
      console.warn("[bootstrap] ADMIN_EMAIL (ou SHOP_EMAIL) manquant : atelier non créé.");
      return;
    }
    business = await db.business.create({
      data: {
        name, slug, email: shopEmail, businessType: "studio",
        description: "Distributeur officiel produits SHW 3DLAB : cartes NFC, porte-clés et pièces imprimées en 3D, fabriqués sur commande.",
        cancellationPolicy: "Annulation possible tant que la fabrication n'a pas commencé.",
      },
    });
    await db.businessSettings.create({ data: { businessId: business.id } });
    console.log(`[bootstrap] atelier « ${name} » créé (/b/${slug})`);
  }

  // 2. Le pack NFC configurable (seulement si l'atelier n'a encore aucun produit NFC)
  if (await ensureNfcPack(business.id)) console.log("[bootstrap] pack NFC créé");

  // 3. Le compte admin : la variable d'environnement est la source de vérité du mot de passe
  if (!adminEmail || adminPassword.length < 8) {
    if (adminEmail || adminPassword) console.warn("[bootstrap] ADMIN_EMAIL / ADMIN_PASSWORD (8+ car.) incomplets : compte admin ignoré.");
    return;
  }
  let profile = await db.profile.findUnique({ where: { email: adminEmail } });
  if (!profile) {
    profile = await db.profile.create({
      data: {
        email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 10),
        fullName: "Administrateur", platformRole: "platform_admin",
      },
    });
    console.log("[bootstrap] compte admin créé");
  } else {
    const data: { passwordHash?: string; platformRole?: string } = {};
    if (!(await bcrypt.compare(adminPassword, profile.passwordHash))) data.passwordHash = await bcrypt.hash(adminPassword, 10);
    if (profile.platformRole !== "platform_admin") data.platformRole = "platform_admin";
    if (Object.keys(data).length > 0) {
      await db.profile.update({ where: { id: profile.id }, data });
      console.log("[bootstrap] compte admin mis à jour");
    }
  }
  await db.businessMember.upsert({
    where: { businessId_userId: { businessId: business.id, userId: profile.id } },
    create: { businessId: business.id, userId: profile.id, role: "owner" },
    update: {},
  });
}
