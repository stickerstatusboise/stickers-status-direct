import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getViewer } from "./auth/session";
import { getDb } from "./db/client";
import { favorites, galleryItems, reviews } from "./db/schema";
import type { Db } from "./db/types";

export const publicGallery = (db: Db, n: number) => db.select().from(galleryItems).where(eq(galleryItems.published, true)).orderBy(asc(galleryItems.sort), desc(galleryItems.createdAt)).limit(n);
export const publicReviews = (db: Db, n: number) => db.select().from(reviews).where(eq(reviews.status, "published")).orderBy(desc(reviews.createdAt)).limit(n);
export async function favoriteIds() {
  const c = await getViewer();
  return new Set(c ? (await (await getDb()).select({ id: favorites.designId }).from(favorites).where(eq(favorites.customerId, c.id))).map((f) => f.id) : []);
}
