/**
 * EVSkinz database. Everything the owner manages (vehicles, templates, products, designs, prices, rules) is data
 * here, so growing the catalog never needs a code change. Money is in cents, lengths are in millimetres.
 */
import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ArtDoc } from "@/lib/art/doc";
import type { TemplateGeometry } from "@/lib/art/geometry";
import type { OrderStatus } from "@/lib/status";

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
const updatedAt = () => at("updated_at").notNull().defaultNow().$onUpdate(() => new Date());

/* ---------- people ---------- */

export const customers = pgTable("customers", {
  id: id(),
  authUserId: uuid("auth_user_id").unique(),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  phone: text("phone"),
  role: text("role").$type<"customer" | "production" | "admin">().notNull().default("customer"),
  createdAt: createdAt(),
});

export interface Address { name: string; line1: string; line2: string; city: string; state: string; zip: string }

export const addresses = pgTable("addresses", {
  id: id(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  label: text("label").notNull().default("Home"),
  address: jsonb("address").$type<Address>().notNull(),
  createdAt: createdAt(),
});

/* ---------- files (object storage) ---------- */

export type FilePurpose = "customer_art" | "reference" | "design_art" | "template_svg" | "cut_file" | "proof" | "photo";

export const files = pgTable("files", {
  id: id(),
  purpose: text("purpose").$type<FilePurpose>().notNull(),
  /** Public files (catalog photos, design previews) can be seen by anyone; everything else needs the owner or staff. */
  isPublic: boolean("is_public").notNull().default(false),
  path: text("path").notNull(),
  /** Smaller web copy made for screens. The original at `path` is what production uses. */
  previewPath: text("preview_path"),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  widthPx: integer("width_px"),
  heightPx: integer("height_px"),
  status: text("status").$type<"pending" | "ready" | "rejected">().notNull().default("pending"),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  guestHash: text("guest_hash"),
  createdAt: createdAt(),
}, (t) => [index("files_guest_idx").on(t.guestHash)]);

/* ---------- vehicles ---------- */

export const manufacturers = pgTable("manufacturers", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const models = pgTable("models", {
  id: id(),
  manufacturerId: uuid("manufacturer_id").notNull().references(() => manufacturers.id),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  photoFileId: uuid("photo_file_id").references(() => files.id, { onDelete: "set null" }),
  intro: text("intro").notNull().default(""),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [unique().on(t.manufacturerId, t.slug)]);

/** One row per model year + generation. Years never share fitment unless each one is verified. */
export const vehicles = pgTable("vehicles", {
  id: id(),
  modelId: uuid("model_id").notNull().references(() => models.id),
  year: integer("year").notNull(),
  generation: text("generation").notNull().default(""),
  active: boolean("active").notNull().default(true),
}, (t) => [unique().on(t.modelId, t.year, t.generation)]);

export const trims = pgTable("trims", {
  id: id(),
  modelId: uuid("model_id").notNull().references(() => models.id),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
}, (t) => [unique().on(t.modelId, t.name)]);

export const savedVehicles = pgTable("saved_vehicles", {
  id: id(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  trimId: uuid("trim_id").references(() => trims.id),
  createdAt: createdAt(),
}, (t) => [unique().on(t.customerId, t.vehicleId)]);

/* ---------- products + templates ---------- */

export const locations = pgTable("locations", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  singular: text("singular").notNull(),
  tagline: text("tagline").notNull().default(""),
  description: text("description").notNull().default(""),
  status: text("status").$type<"active" | "coming_soon" | "hidden">().notNull().default("coming_soon"),
  /** Which built-in illustration stands in until a photo is uploaded */
  scene: text("scene").$type<"frunk" | "b-pillar" | "door-jamb" | "interior" | "exterior">().notNull().default("exterior"),
  photoFileId: uuid("photo_file_id").references(() => files.id, { onDelete: "set null" }),
  sort: integer("sort").notNull().default(0),
});

export const products = pgTable("products", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  modelId: uuid("model_id").notNull().references(() => models.id),
  locationId: uuid("location_id").notNull().references(() => locations.id),
  description: text("description").notNull().default(""),
  includes: jsonb("includes").$type<string[]>().notNull().default([]),
  basePriceCents: integer("base_price_cents").notNull(),
  difficulty: integer("difficulty").notNull().default(2),
  installMinutes: text("install_minutes").notNull().default(""),
  installSteps: jsonb("install_steps").$type<string[]>().notNull().default([]),
  allowPremade: boolean("allow_premade").notNull().default(true),
  allowCustom: boolean("allow_custom").notNull().default(true),
  allowStudio: boolean("allow_studio").notNull().default(true),
  published: boolean("published").notNull().default(false),
  isDemo: boolean("is_demo").notNull().default(false),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const productPhotos = pgTable("product_photos", {
  id: id(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  fileId: uuid("file_id").notNull().references(() => files.id),
  kind: text("kind").$type<"installed" | "before" | "after" | "detail">().notNull().default("installed"),
  alt: text("alt").notNull().default(""),
  sort: integer("sort").notNull().default(0),
});

/** What the customer picks on a product: complete kit, driver side only, ... `pieces` are template piece keys. */
export const productKits = pgTable("product_kits", {
  id: id(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** Empty = every piece in the template */
  pieces: jsonb("pieces").$type<string[]>().notNull().default([]),
  priceDeltaCents: integer("price_delta_cents").notNull().default(0),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const templates = pgTable("templates", {
  id: id(),
  productId: uuid("product_id").notNull().references(() => products.id),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

/** Once approved a version is frozen. Changes make a new version, so past orders keep the exact shape they bought. */
export const templateVersions = pgTable("template_versions", {
  id: id(),
  templateId: uuid("template_id").notNull().references(() => templates.id),
  version: integer("version").notNull(),
  status: text("status").$type<"draft" | "approved" | "retired">().notNull().default("draft"),
  geometry: jsonb("geometry").$type<TemplateGeometry>(),
  sourceFileId: uuid("source_file_id").references(() => files.id),
  cutFileId: uuid("cut_file_id").references(() => files.id),
  notes: text("notes").notNull().default(""),
  isDemo: boolean("is_demo").notNull().default(false),
  approvedAt: at("approved_at"),
  approvedBy: text("approved_by"),
  createdAt: createdAt(),
}, (t) => [unique().on(t.templateId, t.version)]);

export const fitments = pgTable("fitments", {
  id: id(),
  templateVersionId: uuid("template_version_id").notNull().references(() => templateVersions.id, { onDelete: "cascade" }),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  /** null = checked for every trim of that year */
  trimId: uuid("trim_id").references(() => trims.id),
  status: text("status").$type<"pending" | "verified" | "rejected">().notNull().default("pending"),
  note: text("note").notNull().default(""),
  verifiedAt: at("verified_at"),
  verifiedBy: text("verified_by"),
}, (t) => [unique("fitments_unique").on(t.templateVersionId, t.vehicleId, t.trimId).nullsNotDistinct(), index("fitments_vehicle_idx").on(t.vehicleId)]);

export const materials = pgTable("materials", {
  id: id(),
  name: text("name").notNull(),
  finish: text("finish").notNull().default(""),
  description: text("description").notNull().default(""),
  priceDeltaCents: integer("price_delta_cents").notNull().default(0),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/* ---------- design library ---------- */

export const collections = pgTable("collections", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Seasonal collections only show between these dates */
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const designs = pgTable("designs", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  /** Built-in vector pattern. null = uses each variant's uploaded artwork. */
  patternKey: text("pattern_key"),
  priceDeltaCents: integer("price_delta_cents").notNull().default(0),
  featured: boolean("featured").notNull().default(false),
  published: boolean("published").notNull().default(false),
  isDemo: boolean("is_demo").notNull().default(false),
  /** Who made it / which license covers it. Required before publishing. */
  rights: text("rights").notNull().default(""),
  /** false = only the templates listed in design_templates */
  allTemplates: boolean("all_templates").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const designCollections = pgTable("design_collections", {
  designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
  collectionId: uuid("collection_id").notNull().references(() => collections.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.designId, t.collectionId] })]);

export const designVariants = pgTable("design_variants", {
  id: id(),
  designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  colors: jsonb("colors").$type<string[]>().notNull().default([]),
  artFileId: uuid("art_file_id").references(() => files.id),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/** Per-template availability and placement (scale, offset, rotation) for a design. */
export const designTemplates = pgTable("design_templates", {
  designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").notNull().references(() => templates.id, { onDelete: "cascade" }),
  scale: real("scale").notNull().default(1),
  offsetX: real("offset_x").notNull().default(0),
  offsetY: real("offset_y").notNull().default(0),
  rotation: real("rotation").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.designId, t.templateId] })]);

export const favorites = pgTable("favorites", {
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  designId: uuid("design_id").notNull().references(() => designs.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.customerId, t.designId] })]);

/* ---------- customer-made designs ---------- */

export const studioDesigns = pgTable("studio_designs", {
  id: id(),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
  guestHash: text("guest_hash"),
  name: text("name").notNull().default("Untitled design"),
  productId: uuid("product_id").notNull().references(() => products.id),
  templateVersionId: uuid("template_version_id").notNull().references(() => templateVersions.id),
  doc: jsonb("doc").$type<ArtDoc>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export interface RequestBrief { description: string; colors: string; text: string; styles: string[]; instructions: string }

export const designRequests = pgTable("design_requests", {
  id: id(),
  seq: serial("seq").notNull().unique(),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  guestHash: text("guest_hash"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  trimId: uuid("trim_id").references(() => trims.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  brief: jsonb("brief").$type<RequestBrief>().notNull(),
  fileIds: jsonb("file_ids").$type<string[]>().notNull().default([]),
  /** Fee and revision limit are fixed at the moment of the request */
  feeCents: integer("fee_cents").notNull(),
  revisionLimit: integer("revision_limit").notNull(),
  status: text("status").$type<"unpaid" | "paid" | "closed">().notNull().default("unpaid"),
  orderId: uuid("order_id"),
  createdAt: createdAt(),
});

/* ---------- pricing rules ---------- */

export const bundles = pgTable("bundles", {
  id: id(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  locationIds: jsonb("location_ids").$type<string[]>().notNull(),
  percentOff: integer("percent_off").notNull(),
  active: boolean("active").notNull().default(true),
});

export const discountCodes = pgTable("discount_codes", {
  id: id(),
  code: text("code").notNull().unique(),
  kind: text("kind").$type<"percent" | "fixed" | "free_shipping">().notNull(),
  value: integer("value").notNull().default(0),
  minSubtotalCents: integer("min_subtotal_cents").notNull().default(0),
  startsAt: at("starts_at"),
  endsAt: at("ends_at"),
  maxUses: integer("max_uses"),
  uses: integer("uses").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const shippingRates = pgTable("shipping_rates", {
  id: id(),
  name: text("name").notNull(),
  detail: text("detail").notNull().default(""),
  priceCents: integer("price_cents").notNull(),
  freeOverCents: integer("free_over_cents"),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/* ---------- cart + checkout ---------- */

export const carts = pgTable("carts", {
  id: id(),
  guestHash: text("guest_hash").unique(),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
  email: text("email"),
  /** The customer ticked "remind me about this cart" */
  remindOk: boolean("remind_ok").notNull().default(false),
  remindedAt: at("reminded_at"),
  convertedAt: at("converted_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type ItemKind = "premade" | "custom" | "studio";

export const cartItems = pgTable("cart_items", {
  id: id(),
  cartId: uuid("cart_id").notNull().references(() => carts.id, { onDelete: "cascade" }),
  kind: text("kind").$type<ItemKind>().notNull(),
  productId: uuid("product_id").notNull().references(() => products.id),
  kitId: uuid("kit_id").notNull().references(() => productKits.id),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  trimId: uuid("trim_id").references(() => trims.id),
  materialId: uuid("material_id").notNull().references(() => materials.id),
  variantId: uuid("variant_id").references(() => designVariants.id),
  studioDesignId: uuid("studio_design_id").references(() => studioDesigns.id),
  requestId: uuid("request_id").references(() => designRequests.id),
  /** Studio designs: exactly what the customer confirmed, unaffected by later edits */
  doc: jsonb("doc").$type<ArtDoc>(),
  templateVersionId: uuid("template_version_id").references(() => templateVersions.id),
  qty: integer("qty").notNull().default(1),
  createdAt: createdAt(),
});

export const checkouts = pgTable("checkouts", {
  id: id(),
  cartId: uuid("cart_id").references(() => carts.id, { onDelete: "set null" }),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  email: text("email").notNull(),
  mode: text("mode").$type<"live" | "test" | "simulated">().notNull(),
  payload: jsonb("payload").notNull(),
  totalCents: integer("total_cents").notNull(),
  stripeSessionId: text("stripe_session_id").unique(),
  status: text("status").$type<"open" | "completed" | "mismatch">().notNull().default("open"),
  orderId: uuid("order_id"),
  createdAt: createdAt(),
});

/* ---------- orders ---------- */

export const orders = pgTable("orders", {
  id: id(),
  seq: serial("seq").notNull().unique(),
  number: text("number").notNull().generatedAlwaysAs(sql`'EVS-' || (10000 + seq)::text`),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  email: text("email").notNull(),
  name: text("name").notNull(),
  phone: text("phone"),
  shipTo: jsonb("ship_to").$type<Address>().notNull(),
  /** Real money, or a test/simulated order. Analytics only count live orders unless asked. */
  mode: text("mode").$type<"live" | "test" | "simulated">().notNull(),
  status: text("status").$type<OrderStatus>().notNull().default("received"),
  subtotalCents: integer("subtotal_cents").notNull(),
  bundleDiscountCents: integer("bundle_discount_cents").notNull().default(0),
  codeDiscountCents: integer("code_discount_cents").notNull().default(0),
  discountCode: text("discount_code"),
  shippingName: text("shipping_name").notNull(),
  shippingCents: integer("shipping_cents").notNull(),
  taxCents: integer("tax_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  refundedCents: integer("refunded_cents").notNull().default(0),
  paymentStatus: text("payment_status").$type<"paid" | "partially_refunded" | "refunded">().notNull().default("paid"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  carrier: text("carrier"),
  trackingNumber: text("tracking_number"),
  shippedAt: at("shipped_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("orders_customer_idx").on(t.customerId), index("orders_status_idx").on(t.status), uniqueIndex("orders_number_idx").on(t.number)]);

/** A frozen copy of what was bought. Later catalog edits never change it. */
export interface ItemSnapshot {
  productName: string; productSlug: string; locationId: string; locationName: string;
  vehicle: string; modelName: string; trim: string | null;
  templateCode: string; templateVersion: number;
  kitName: string; pieces: string[];
  materialName: string; materialFinish: string;
  designName: string | null; variantName: string | null;
  isDemo: boolean;
}

export const orderItems = pgTable("order_items", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  kind: text("kind").$type<ItemKind>().notNull(),
  productId: uuid("product_id").notNull().references(() => products.id),
  kitId: uuid("kit_id").notNull(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  trimId: uuid("trim_id"),
  materialId: uuid("material_id").notNull(),
  templateVersionId: uuid("template_version_id").notNull().references(() => templateVersions.id),
  designId: uuid("design_id"),
  variantId: uuid("variant_id"),
  requestId: uuid("request_id").references(() => designRequests.id),
  /** The artwork as ordered; null for custom work until staff design it */
  doc: jsonb("doc").$type<ArtDoc>(),
  snapshot: jsonb("snapshot").$type<ItemSnapshot>().notNull(),
  qty: integer("qty").notNull(),
  unitCents: integer("unit_cents").notNull(),
  designFeeCents: integer("design_fee_cents").notNull().default(0),
  lineCents: integer("line_cents").notNull(),
  revisionLimit: integer("revision_limit").notNull().default(0),
  /** Final print-ready artwork uploaded by staff (custom work, or a hand-tuned replacement) */
  finalArtFileId: uuid("final_art_file_id").references(() => files.id),
}, (t) => [index("order_items_order_idx").on(t.orderId)]);

export const proofs = pgTable("proofs", {
  id: id(),
  orderItemId: uuid("order_item_id").notNull().references(() => orderItems.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  fileId: uuid("file_id").notNull().references(() => files.id),
  status: text("status").$type<"sent" | "changes_requested" | "approved">().notNull().default("sent"),
  staffNote: text("staff_note").notNull().default(""),
  customerNote: text("customer_note").notNull().default(""),
  sentAt: at("sent_at").notNull().defaultNow(),
  answeredAt: at("answered_at"),
}, (t) => [unique().on(t.orderItemId, t.version)]);

export const orderEvents = pgTable("order_events", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  status: text("status").$type<OrderStatus>(),
  text: text("text").notNull(),
  actor: text("actor").notNull(),
  customerVisible: boolean("customer_visible").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [index("order_events_order_idx").on(t.orderId)]);

export const internalNotes = pgTable("internal_notes", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  author: text("author").notNull(),
  text: text("text").notNull(),
  createdAt: createdAt(),
});

export const refunds = pgTable("refunds", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  amountCents: integer("amount_cents").notNull(),
  reason: text("reason").notNull().default(""),
  stripeRefundId: text("stripe_refund_id"),
  status: text("status").$type<"pending" | "done" | "failed">().notNull().default("pending"),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
});

/* ---------- content + marketing ---------- */

export const reviews = pgTable("reviews", {
  id: id(),
  orderItemId: uuid("order_item_id").notNull().unique().references(() => orderItems.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  displayName: text("display_name").notNull(),
  rating: integer("rating").notNull(),
  body: text("body").notNull(),
  status: text("status").$type<"pending" | "published" | "rejected">().notNull().default("pending"),
  createdAt: createdAt(),
});

export const galleryItems = pgTable("gallery_items", {
  id: id(),
  fileId: uuid("file_id").notNull().references(() => files.id),
  caption: text("caption").notNull().default(""),
  vehicle: text("vehicle").notNull().default(""),
  published: boolean("published").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  createdAt: createdAt(),
});

export const subscribers = pgTable("subscribers", {
  email: text("email").primaryKey(),
  source: text("source").notNull().default("site"),
  unsubscribedAt: at("unsubscribed_at"),
  createdAt: createdAt(),
});

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  topic: text("topic").notNull(),
  message: text("message").notNull(),
  handled: boolean("handled").notNull().default(false),
  createdAt: createdAt(),
});

/** Every email the site sends or would have sent. `skipped` means no email service is connected. */
export const emailLog = pgTable("email_log", {
  id: id(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").$type<"sent" | "failed" | "skipped">().notNull(),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", { key: text("key").primaryKey(), value: jsonb("value").notNull() });

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: at("reset_at").notNull(),
});

/** Phase 3. Not used until an AI provider is connected (see src/server/ai). */
export const aiGenerations = pgTable("ai_generations", {
  id: id(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  status: text("status").$type<"blocked" | "done" | "failed">().notNull(),
  fileIds: jsonb("file_ids").$type<string[]>().notNull().default([]),
  costCents: integer("cost_cents").notNull().default(0),
  usedCredit: boolean("used_credit").notNull().default(false),
  createdAt: createdAt(),
});
export const aiCredits = pgTable("ai_credits", {
  customerId: uuid("customer_id").primaryKey().references(() => customers.id, { onDelete: "cascade" }),
  balance: integer("balance").notNull().default(0),
});

export type Customer = typeof customers.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type Location = typeof locations.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Proof = typeof proofs.$inferSelect;
export type TemplateVersion = typeof templateVersions.$inferSelect;
export type DesignRequest = typeof designRequests.$inferSelect;
