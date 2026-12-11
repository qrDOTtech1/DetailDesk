import { formatCents, formatDateTime } from "@/lib/utils";

const layout = (title: string, body: string, footer = "") => `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f4f4f5;font-family:Segoe UI,Arial,sans-serif;color:#18181b;">
<div style="max-width:560px;margin:24px auto;background:#ffffff;border-radius:8px;border:1px solid #e4e4e7;overflow:hidden;">
  <div style="padding:20px 28px;border-bottom:1px solid #e4e4e7;">
    <strong style="font-size:16px;">${title}</strong>
  </div>
  <div style="padding:24px 28px;font-size:14px;line-height:1.6;">${body}</div>
  <div style="padding:16px 28px;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a;">
    ${footer || "DetailDesk — Distributeur officiel produits SHW 3DLAB."}
  </div>
</div></body></html>`;

type BookingInfo = {
  businessName: string;
  customerName: string;
  serviceName: string;
  startsAt: string;
  timezone: string;
  totalCents: number;
  depositCents: number;
  cancelUrl?: string;
};

export function welcomeEmail(name: string) {
  return {
    subject: "Bienvenue sur DetailDesk",
    html: layout(
      "Bienvenue sur DetailDesk 👋",
      `<p>Bonjour ${name || ""},</p>
       <p>Votre compte est prêt. Prochaines étapes :</p>
       <ol><li>Créez votre atelier</li><li>Ajoutez vos produits</li><li>Connectez Stripe pour encaisser</li><li>Partagez le lien de votre boutique</li></ol>
       <p>Bonne fabrication !</p>`
    ),
  };
}

export function bookingConfirmationEmail(b: BookingInfo) {
  return {
    subject: `Commande reçue — ${b.businessName}`,
    html: layout(
      `Commande reçue chez ${b.businessName}`,
      `<p>Bonjour ${b.customerName},</p>
       <p>Votre commande est enregistrée :</p>
       <table style="width:100%;font-size:14px;">
         <tr><td style="padding:4px 0;color:#71717a;">Produit</td><td><strong>${b.serviceName}</strong></td></tr>
         <tr><td style="padding:4px 0;color:#71717a;">Date</td><td><strong>${formatDateTime(b.startsAt, b.timezone)}</strong></td></tr>
         <tr><td style="padding:4px 0;color:#71717a;">Prix total</td><td>${formatCents(b.totalCents)}</td></tr>
         ${b.depositCents > 0 ? `<tr><td style="padding:4px 0;color:#71717a;">Payé en ligne</td><td>${formatCents(b.depositCents)}</td></tr>` : ""}
       </table>
       ${b.cancelUrl ? `<p style="margin-top:16px;">Suivre ou annuler ma commande : <a href="${b.cancelUrl}">ouvrir ma commande</a></p>` : ""}`,
      `Commande chez ${b.businessName}.`
    ),
  };
}

export function paymentConfirmationEmail(b: BookingInfo) {
  return {
    subject: `Paiement reçu — ${b.businessName}`,
    html: layout(
      "Paiement confirmé ✅",
      `<p>Bonjour ${b.customerName},</p>
       <p>Nous avons bien reçu votre paiement de <strong>${formatCents(b.depositCents)}</strong> pour :</p>
       <p><strong>${b.serviceName}</strong> — ${formatDateTime(b.startsAt, b.timezone)}</p>
       ${b.totalCents - b.depositCents > 0 ? `<p>Reste à régler à la remise : ${formatCents(b.totalCents - b.depositCents)}.</p>` : "<p>Votre commande passe en fabrication.</p>"}`,
      `Paiement traité pour ${b.businessName}.`
    ),
  };
}

export function bookingReminderEmail(b: BookingInfo, customMessage?: string | null) {
  return {
    subject: `Votre commande ${b.businessName} avance`,
    html: layout(
      "Votre commande est en cours 🛠️",
      `<p>Bonjour ${b.customerName},</p>
       <p>Petit point sur votre commande :</p>
       <p><strong>${b.serviceName}</strong> chez <strong>${b.businessName}</strong><br/>
       ${formatDateTime(b.startsAt, b.timezone)}</p>
       ${customMessage ? `<p>${customMessage}</p>` : ""}
       ${b.cancelUrl ? `<p>Suivre ma commande : <a href="${b.cancelUrl}">ouvrir ma commande</a></p>` : ""}`
    ),
  };
}

export function reviewRequestEmail(args: {
  businessName: string; customerName: string; serviceName: string; reviewUrl: string;
}) {
  return {
    subject: `Ton avis compte — ${args.businessName}`,
    html: layout(
      `Merci pour ta commande chez ${args.businessName} !`,
      `<p>Bonjour ${args.customerName},</p>
       <p>Merci d'avoir fait confiance à ${args.businessName} pour ton <strong>${args.serviceName}</strong>.</p>
       <p>Si tu es satisfait de ta commande, un avis Google prend 30 secondes et aide énormément :</p>
       <p style="text-align:center;margin:20px 0;">
         <a href="${args.reviewUrl}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;">Laisser un avis ⭐</a>
       </p>
       <p>Merci beaucoup !</p>`,
      `Message envoyé au nom de ${args.businessName}.`
    ),
  };
}

export function rebookingEmail(args: {
  businessName: string; customerName: string; serviceName: string; bookingUrl: string; days: number;
}) {
  return {
    subject: `Une nouvelle commande chez ${args.businessName} ?`,
    html: layout(
      "Envie d'en commander d'autres ? 🛍️",
      `<p>Bonjour ${args.customerName},</p>
       <p>Ça fait environ ${args.days} jours depuis ta commande <strong>${args.serviceName}</strong> chez ${args.businessName}.</p>
       <p>Besoin de compléter ton stock ou d'offrir un autre exemplaire ? La boutique est ouverte :</p>
       <p style="text-align:center;margin:20px 0;">
         <a href="${args.bookingUrl}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;">Retourner à la boutique</a>
       </p>`,
      `Message envoyé au nom de ${args.businessName}.`
    ),
  };
}

export function newBookingProEmail(args: {
  customerName: string; customerPhone?: string | null; serviceName: string;
  startsAt: string; timezone: string; totalCents: number; depositCents: number;
  depositPaid: boolean; vehicle?: string | null; dashboardUrl: string;
}) {
  return {
    subject: `Nouvelle commande — ${args.customerName}, ${formatCents(args.totalCents)}`,
    html: layout(
      "Nouvelle commande 🛍️",
      `<table style="width:100%;font-size:14px;">
         <tr><td style="padding:4px 0;color:#71717a;">Client</td><td><strong>${args.customerName}</strong>${args.customerPhone ? ` — ${args.customerPhone}` : ""}</td></tr>
         <tr><td style="padding:4px 0;color:#71717a;">Produit</td><td>${args.serviceName}</td></tr>
         ${args.vehicle ? `<tr><td style="padding:4px 0;color:#71717a;">Détails</td><td>${args.vehicle}</td></tr>` : ""}
         <tr><td style="padding:4px 0;color:#71717a;">Date</td><td><strong>${formatDateTime(args.startsAt, args.timezone)}</strong></td></tr>
         <tr><td style="padding:4px 0;color:#71717a;">Total</td><td>${formatCents(args.totalCents)}</td></tr>
         ${args.depositCents > 0 ? `<tr><td style="padding:4px 0;color:#71717a;">Paiement en ligne</td><td>${formatCents(args.depositCents)} ${args.depositPaid ? "✅ payé" : "⏳ en attente"}</td></tr>` : ""}
       </table>
       <p style="text-align:center;margin:20px 0;">
         <a href="${args.dashboardUrl}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;">Voir la commande</a>
       </p>`,
      "Notification DetailDesk — boutique SHW 3DLAB."
    ),
  };
}

export function portalMagicLinkEmail(args: { businessName: string; loginUrl: string }) {
  return {
    subject: `Ton espace client — ${args.businessName}`,
    html: layout(
      `Connexion à ton espace client`,
      `<p>Bonjour,</p>
       <p>Clique sur le bouton ci-dessous pour accéder à ton espace client chez <strong>${args.businessName}</strong> (lien valable 15 minutes, utilisable une seule fois) :</p>
       <p style="text-align:center;margin:20px 0;">
         <a href="${args.loginUrl}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;">Accéder à mon espace</a>
       </p>
       <p>Si tu n'es pas à l'origine de cette demande, ignore simplement cet email.</p>`,
      `Espace client ${args.businessName}.`
    ),
  };
}

export function passwordResetEmail(resetUrl: string) {
  return {
    subject: "Réinitialise ton mot de passe DetailDesk",
    html: layout(
      "Réinitialisation du mot de passe",
      `<p>Tu as demandé à réinitialiser ton mot de passe.</p>
       <p><a href="${resetUrl}">Clique ici pour choisir un nouveau mot de passe</a> (valable 1 heure).</p>
       <p>Si tu n'es pas à l'origine de cette demande, ignore cet email.</p>`
    ),
  };
}

export function bookingCancelledEmail(b: BookingInfo) {
  return {
    subject: `Commande annulée — ${b.businessName}`,
    html: layout(
      "Commande annulée",
      `<p>Bonjour ${b.customerName},</p>
       <p>Votre commande <strong>${b.serviceName}</strong> du ${formatDateTime(b.startsAt, b.timezone)} chez ${b.businessName} a bien été annulée (remboursement éventuel traité par l'atelier).</p>
       <p>Vous pouvez repasser commande à tout moment.</p>`
    ),
  };
}

export function orderStatusEmail(args: {
  businessName: string; customerName: string; serviceName: string; status: "confirmed" | "completed";
  trackUrl: string; tracking?: string | null; delivery: string;
}) {
  const ready = args.status === "completed";
  const subject = ready ? `Votre commande est prête — ${args.businessName}` : `Votre commande est en fabrication — ${args.businessName}`;
  const body = ready
    ? `<p>Bonjour ${args.customerName},</p>
       <p>Bonne nouvelle : votre commande <strong>${args.serviceName}</strong> est ${args.delivery === "ship" ? "expédiée" : "prête à être retirée"}.</p>
       ${args.tracking ? `<p>Suivi colis : <strong>${args.tracking}</strong></p>` : ""}`
    : `<p>Bonjour ${args.customerName},</p>
       <p>Votre commande <strong>${args.serviceName}</strong> vient de passer en <strong>fabrication</strong>. Nous vous prévenons dès qu'elle est prête.</p>`;
  return {
    subject,
    html: layout(ready ? "Commande prête 📦" : "Commande en fabrication 🛠️",
      `${body}<p style="text-align:center;margin:20px 0;"><a href="${args.trackUrl}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;">Suivre ma commande</a></p>`,
      `Commande chez ${args.businessName}.`),
  };
}
