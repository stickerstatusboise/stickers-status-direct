/** Which outside services are connected. Pages use this to hide or explain anything that isn't. */
export const isDev = () => process.env.NODE_ENV === "development";

export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}
/** Demo sign-in buttons. Only on a developer's own computer, never in a production build. */
export const devLoginEnabled = () => isDev() && !supabaseEnv();
export const authReady = () => !!supabaseEnv() || devLoginEnabled();

/** live = real cards. test = Stripe test cards. simulated = no Stripe, local development only. off = can't check out. */
export type PayMode = "live" | "test" | "simulated" | "off";
export function payMode(env: Record<string, string | undefined> = process.env): PayMode {
  const k = env.STRIPE_SECRET_KEY;
  if (k) return /^(sk|rk)_test_/.test(k) ? "test" : "live";
  return env.NODE_ENV === "development" ? "simulated" : "off";
}
export const emailReady = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");
