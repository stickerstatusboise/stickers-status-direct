import "server-only";
import { after } from "next/server";
import { getDb } from "../db/client";
import { emailConfigured, resendMailer, shopEmail, siteUrl } from "./mailer";
import { deliverEmails } from "./outbox";

/** Send whatever is waiting in the outbox. Never throws: a failed email is retried later and must not break a page. */
export async function sendQueuedEmails() {
  if (!emailConfigured() || !process.env.DATABASE_URL) return null;
  try {
    const r = await deliverEmails(getDb(), resendMailer(), {
      siteUrl: siteUrl(),
      shopEmail: shopEmail(),
    });
    if (r.failed) console.error(`[email] ${r.failed} email(s) failed; they'll be retried`);
    return r;
  } catch (e) {
    console.error("[email] delivery run failed", e);
    return null;
  }
}

/** Send queued emails once the response has gone out, so the customer isn't kept waiting. */
export function sendQueuedEmailsAfterResponse() {
  after(sendQueuedEmails);
}
