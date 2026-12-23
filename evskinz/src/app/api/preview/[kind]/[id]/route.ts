import { and, eq } from "drizzle-orm";
import { designDoc, isUuid, type ArtDoc } from "@/lib/art/doc";
import type { TemplateGeometry } from "@/lib/art/geometry";
import { isStaff } from "@/server/auth/actor";
import { getActor } from "@/server/auth/session";
import { findCart, loadCart } from "@/server/cart";
import { getVariantArt } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { orderItems, orders, studioDesigns, templateVersions } from "@/server/db/schema";
import { previewSvg, svgResponse } from "@/server/render";
import { getStorage } from "@/server/storage";

/** A skin trimmed to its template: /variant/<id>?t=<template version>, /studio/<id>, /cart/<item>, /order/<item> */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params, db = await getDb(), none = new Response("Not found", { status: 404 });
  if (!isUuid(id)) return none;
  const geometry = async (tv: string) => (await db.select().from(templateVersions).where(eq(templateVersions.id, tv)))[0];
  let doc: ArtDoc | null = null, g: TemplateGeometry | null = null, pieces: string[] = [], cache = "private, max-age=60";
  if (kind === "variant") {
    const tv = new URL(req.url).searchParams.get("t"), v = isUuid(tv) ? await geometry(tv) : null;
    const art = v?.status !== "draft" && v ? await getVariantArt(db, id, v.templateId) : null;
    if (!v?.geometry || !art) return none;
    doc = designDoc(art.art, v.geometry, art.placement); g = v.geometry; cache = "public, max-age=300, stale-while-revalidate=86400";
  } else {
    const a = await getActor();
    if (kind === "studio") {
      const [s] = await db.select().from(studioDesigns).where(eq(studioDesigns.id, id));
      if (!s || !(isStaff(a.customer) || (a.customer && s.customerId === a.customer.id) || (a.guestHash && s.guestHash === a.guestHash))) return none;
      doc = s.doc; g = (await geometry(s.templateVersionId))?.geometry ?? null;
    } else if (kind === "cart") {
      const l = (await findCart(db, a)) && (await loadCart(db, a)).lines.find((x) => x.id === id);
      if (!l || !l.ids.templateVersionId) return none;
      doc = l.doc; pieces = l.snapshot.pieces; g = (await geometry(l.ids.templateVersionId))?.geometry ?? null;
    } else if (kind === "order") {
      const [i] = await db.select({ i: orderItems, customerId: orders.customerId }).from(orderItems).innerJoin(orders, and(eq(orders.id, orderItems.orderId))).where(eq(orderItems.id, id));
      if (!i || !(isStaff(a.customer) || (a.customer && i.customerId === a.customer.id))) return none;
      doc = i.i.doc; pieces = i.i.snapshot.pieces; g = (await geometry(i.i.templateVersionId))?.geometry ?? null;
    }
  }
  return g ? svgResponse(await previewSvg(db, getStorage(), doc, g, pieces), cache) : none;
}
