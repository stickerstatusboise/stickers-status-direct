import type Stripe from "stripe";
import { fulfillCheckout } from "@/server/checkout";
import { getDb } from "@/server/db/client";
import { stripe, stripePayments } from "@/server/stripe";

/** Stripe calls this when a payment goes through. The signature proves it's Stripe; repeats are harmless. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET, sig = req.headers.get("stripe-signature");
  if (!secret || !sig || !process.env.STRIPE_SECRET_KEY) return new Response("Not configured", { status: 400 });
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(await req.text(), sig, secret); } catch { return new Response("Bad signature", { status: 400 }); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    try { await fulfillCheckout(await getDb(), stripePayments(), event.data.object.id); }
    catch (e) { console.error("[stripe] fulfilment failed", event.data.object.id, e); return new Response("Failed", { status: 500 }); }
  }
  return Response.json({ received: true });
}
