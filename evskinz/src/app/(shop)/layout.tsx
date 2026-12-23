import { Analytics } from "@/components/site/Analytics";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { isStaff } from "@/server/auth/actor";
import { getActor } from "@/server/auth/session";
import { cartCount } from "@/server/cart";
import { selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { payMode } from "@/server/env";
import { getSettings } from "@/server/settings";
import { myVehicle } from "@/server/vehicle";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const db = await getDb(), a = await getActor();
  const [data, vehicle, cart, s] = await Promise.all([selectorData(db), myVehicle(), cartCount(db, a), getSettings(db)]);
  return <>
    {payMode() !== "live" && <p className="bg-volt px-4 py-1.5 text-center text-[0.95rem] font-semibold text-jet">Preview store. Products are demonstrations and no real orders are taken.</p>}
    <Header data={data} vehicle={vehicle} cart={cart} user={a.customer && { staff: isStaff(a.customer) }} />
    <main id="main" className="min-h-[60vh]">{children}</main>
    <Footer s={s} />
    <Analytics ga={process.env.NEXT_PUBLIC_GA_ID} pixel={process.env.NEXT_PUBLIC_META_PIXEL_ID} />
  </>;
}
