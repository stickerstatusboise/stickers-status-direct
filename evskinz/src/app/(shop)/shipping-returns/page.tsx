import { eq } from "drizzle-orm";
import { Legal } from "@/components/site/Legal";
import { money } from "@/lib/format";
import { getDb } from "@/server/db/client";
import { shippingRates } from "@/server/db/schema";
export const metadata = { title: "Shipping and returns", alternates: { canonical: "/shipping-returns" } };
export default async function Shipping() { const r = await (await getDb()).select().from(shippingRates).where(eq(shippingRates.active, true)).orderBy(shippingRates.sort); return <Legal title="Shipping and returns"><h2>Shipping</h2><p>We ship within the United States. Rates today:</p><ul>{r.map((x) => <li key={x.id}>{x.name}, {x.detail}: {money(x.priceCents)}{x.freeOverCents ? `, free on orders over ${money(x.freeOverCents)}` : ""}</li>)}</ul><p>You&apos;ll get a tracking number by email when your order ships.</p><h2>If we got it wrong</h2><p>If a skin arrives damaged, misprinted, or doesn&apos;t match the vehicle on your order, contact us with photos before installing it. We&apos;ll remake it or refund it.</p><h2>Returns</h2><p>Every skin is made for one vehicle and one design, so we can&apos;t resell returns. The owner still needs to set the return window and any restocking terms.</p><h2>Cancellations</h2><p>Contact us right away. We can cancel until printing starts. Design fees may not be refundable once a designer has begun.</p></Legal>; }
