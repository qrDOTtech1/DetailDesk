import * as Sentry from "@sentry/nextjs";

/**
 * Server-side error monitoring. Only active when SENTRY_DSN is set —
 * without it the app behaves exactly as before.
 */
export async function register() {
  // Boutique prête dès le premier démarrage : atelier SHW + pack NFC + compte admin (variables d'environnement)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { bootstrapShop } = await import("./lib/bootstrap");
      await bootstrapShop();
    } catch (e) {
      console.error("[bootstrap] échec (le site démarre quand même) :", e);
    }
  }

  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.APP_ENV ?? "development",
      tracesSampleRate: 0.05,
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
