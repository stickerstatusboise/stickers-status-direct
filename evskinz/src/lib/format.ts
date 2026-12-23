export const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const priceTag = (cents: number) => (cents % 100 ? money(cents) : `$${(cents / 100).toLocaleString("en-US")}`);
export const day = (d: Date | string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Boise" });
export const dayTime = (d: Date | string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Boise" });
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
export const mmIn = (mm: number) => `${(mm / 25.4).toFixed(1)}″`;
export const vehicleLabel = (v: { year: number; make: string; model: string; generation?: string | null }) => `${v.year} ${v.make} ${v.model}${v.generation ? ` (${v.generation})` : ""}`;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
