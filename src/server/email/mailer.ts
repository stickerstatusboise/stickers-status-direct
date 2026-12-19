/* Server code only (uses the email API key). Not marked "server-only" so tests can import it. */

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** The email service drops a repeat with the same key, so a retry can't send twice. */
  idempotencyKey?: string;
}

/** What the email code needs from an email service. The real one is Resend; tests use a fake. */
export interface Mailer {
  send(email: OutgoingEmail): Promise<{ id: string }>;
}

export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** The site's public address, for links in emails. */
export function siteUrl() {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

/** Where staff alerts go (and where customer replies land). */
export const shopEmail = () => process.env.SHOP_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim() || null;

export function resendMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) throw new Error("Email isn't set up: add RESEND_API_KEY and EMAIL_FROM.");
  // RESEND_API_URL is only for local testing against a stand-in server
  const base = (process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/+$/, "");
  return {
    async send(m) {
      const res = await fetch(`${base}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          ...(m.idempotencyKey ? { "Idempotency-Key": m.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!res.ok || !data.id) throw new Error(`Email service said ${res.status}: ${data.message ?? "no message"}`);
      return { id: data.id };
    },
  };
}
