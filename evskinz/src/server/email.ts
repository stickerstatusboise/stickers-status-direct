import { emailLog } from "./db/schema";
import type { Db } from "./db/types";
import { emailReady, siteUrl } from "./env";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sends through Resend when it's connected. Always logged, and never blocks an order if sending fails. */
export async function sendEmail(db: Db, m: { to: string; subject: string; body: string; link?: { label: string; path: string } }) {
  const url = m.link ? siteUrl() + m.link.path : null;
  let status: "sent" | "failed" | "skipped" = "skipped";
  if (emailReady()) {
    const html = `<div style="background:#080808;padding:32px 16px;font-family:Arial,sans-serif;color:#fff"><div style="max-width:520px;margin:auto;background:#181818;padding:32px"><p style="font-size:22px;font-weight:bold;margin:0 0 20px">EV<span style="color:#FFE500">SKINZ</span></p>${m.body.split("\n\n").map((p) => `<p style="font-size:15px;line-height:1.6;color:#ddd">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}${url ? `<p><a href="${esc(url)}" style="display:inline-block;background:#FFE500;color:#080808;padding:14px 22px;font-weight:bold;text-decoration:none">${esc(m.link!.label)}</a></p>` : ""}</div></div>`;
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to: m.to, subject: m.subject, html, text: m.body + (url ? `\n\n${m.link!.label}: ${url}` : "") }), signal: AbortSignal.timeout(10_000) });
      status = r.ok ? "sent" : "failed";
      if (!r.ok) console.error("[email]", r.status, (await r.text()).slice(0, 300));
    } catch (e) { status = "failed"; console.error("[email]", e); }
  }
  await db.insert(emailLog).values({ to: m.to, subject: m.subject, body: m.body + (url ? `\n\n${url}` : ""), status });
  return status;
}
