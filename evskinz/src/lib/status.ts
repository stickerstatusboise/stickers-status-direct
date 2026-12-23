/** Order stages: what customers see and which moves staff may make. */
export const ORDER_STATUSES = ["received", "designing", "awaiting_approval", "preparing", "printing", "finishing", "quality", "packaged", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS: Record<OrderStatus, { label: string; note: string }> = {
  received: { label: "Order received", note: "We have your order and payment." },
  designing: { label: "Design in progress", note: "Our designers are working on your artwork." },
  awaiting_approval: { label: "Awaiting your approval", note: "Your proof is ready. We print once you approve it." },
  preparing: { label: "Preparing for production", note: "We're setting up your print and cut files." },
  printing: { label: "Printing", note: "Your skin is on the printer." },
  finishing: { label: "Laminating and cutting", note: "Protective laminate goes on, then the plotter cuts every edge." },
  quality: { label: "Quality control", note: "We're checking color, cut and fit against the template." },
  packaged: { label: "Packaged", note: "Boxed with install tools, waiting for the carrier." },
  shipped: { label: "Shipped", note: "On its way to you." },
  delivered: { label: "Delivered", note: "Time to install." },
  cancelled: { label: "Cancelled", note: "This order was cancelled." },
};

/** Only the stages that apply: design and approval show up when an item needs them. */
export function stagesFor(o: { hasCustom: boolean; hasProof: boolean }): OrderStatus[] {
  return ORDER_STATUSES.filter((s) => s !== "cancelled" && (s !== "designing" || o.hasCustom) && (s !== "awaiting_approval" || o.hasCustom || o.hasProof));
}

const PRODUCTION: OrderStatus[] = ["preparing", "printing", "finishing", "quality", "packaged", "shipped", "delivered"];
export const isProduction = (s: OrderStatus) => PRODUCTION.includes(s);
/** Being made or waiting to be made */
export const OPEN_STATUSES: OrderStatus[] = ["received", "designing", "awaiting_approval", "preparing", "printing", "finishing", "quality", "packaged"];

export interface GateItem { kind: "premade" | "custom" | "studio"; latestProof: "sent" | "changes_requested" | "approved" | null }

/** Why an order can't enter production yet, or null when it can. */
export function productionBlock(o: { paymentStatus: string; items: GateItem[] }): string | null {
  if (o.paymentStatus === "refunded") return "This order was refunded.";
  if (o.items.some((i) => i.kind === "custom" && i.latestProof !== "approved")) return "A custom design is still waiting for the customer to approve its proof.";
  if (o.items.some((i) => i.latestProof && i.latestProof !== "approved")) return "A proof is still waiting for the customer's approval.";
  return null;
}
/** Same stages, worded for staff */
export const staffLabel = (s: OrderStatus) => (s === "awaiting_approval" ? "Waiting for customer approval" : STATUS[s].label);
