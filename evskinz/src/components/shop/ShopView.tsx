import Link from "next/link";
import { ProductCard } from "./cards";
import { VehicleSelector } from "../site/VehicleSelector";
import type { ProductCard as P, SelectorData, Vehicle } from "@/server/catalog";

export function ShopGrid({ products, art }: { products: P[]; art?: string }) { return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{products.map((p) => <ProductCard key={p.id} p={p} art={art} />)}</div>; }
export function NoFit({ vehicle }: { vehicle: Vehicle | null }) {
  return <div className="border border-dashed border-[#555] p-8"><h3>No confirmed fit yet</h3><p className="mt-2 max-w-xl text-[#d0d0d0]">{vehicle ? `We haven't verified a template for the ${vehicle.label} here.` : "Nothing is available here right now."} We don&apos;t sell a skin until it&apos;s been checked on the car.</p><Link href="/contact?topic=Fitment" className="btn btn-line mt-5">Ask about your vehicle</Link></div>;
}
export function PickVehicle({ data, vehicle, then }: { data: SelectorData; vehicle: Vehicle | null; then?: string }) { return <div className="panel"><h2 className="mb-4 !text-2xl">{vehicle ? "Change vehicle" : "Start with your vehicle"}</h2><VehicleSelector key={vehicle?.id} data={data} current={vehicle} then={then} /></div>; }
