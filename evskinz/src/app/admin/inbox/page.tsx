import { asc, desc, isNull, sql } from "drizzle-orm";
import { handleMessage } from "@/app/admin/actions";
import { Empty, Head, Row, Section } from "@/components/admin/ui";
import { ActionForm, Submit } from "@/components/ui/Form";
import { dayTime } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

const LOG = { sent: "Sent", failed: "Failed", skipped: "Not sent, no email service" };
export default async function Inbox() {
  await requireAdmin("/admin/inbox");
  const db = await getDb();
  const [msgs, [subs], mail] = await Promise.all([db.select().from(t.contactMessages).orderBy(asc(t.contactMessages.handled), desc(t.contactMessages.createdAt)).limit(200), db.select({ n: sql<number>`count(*)::int` }).from(t.subscribers).where(isNull(t.subscribers.unsubscribedAt)), db.select().from(t.emailLog).orderBy(desc(t.emailLog.createdAt)).limit(50)]);
  return <><Head title="Inbox" />
    {msgs.length ? msgs.map((m) => <Row key={m.id} title={m.name} meta={`${m.topic}, ${dayTime(m.createdAt)}`} open={!m.handled} tags={m.handled ? <span className="tag">Done</span> : <span className="tag tag-volt">New</span>}><p className="whitespace-pre-line">{m.message}</p><div className="mt-4 flex flex-wrap items-center gap-5"><a className="btn btn-volt btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent(`EVSkinz: ${m.topic}`)}`}>Reply to {m.email}</a><ActionForm action={handleMessage}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="handled" value={m.handled ? "0" : "1"} /><Submit className="link">{m.handled ? "Mark as new" : "Mark as done"}</Submit></ActionForm></div></Row>) : <Empty>No messages. The contact form sends them here.</Empty>}
    <Section title="Email signups"><p>{subs.n} {subs.n === 1 ? "person has" : "people have"} signed up.</p><p className="hint mt-1">Import the file into your email marketing service to send campaigns. This site doesn&apos;t send newsletters.</p><a href="/admin/inbox/subscribers" download className="btn btn-line btn-sm mt-4">Download CSV</a></Section>
    <Section title="Recent emails from the site">{mail.length ? mail.map((m) => <Row key={m.id} title={m.subject} meta={`${m.to}, ${dayTime(m.createdAt)}`} tags={<span className={`tag ${m.status === "failed" ? "!bg-red-800" : ""}`}>{LOG[m.status]}</span>}><p className="whitespace-pre-line">{m.body}</p></Row>) : <Empty>Order updates and proof notices are listed here once they go out.</Empty>}</Section></>;
}
