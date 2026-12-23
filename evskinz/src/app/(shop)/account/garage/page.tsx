import { eq } from "drizzle-orm";
import { removeVehicle } from "@/app/actions";
import { UseVehicle } from "@/components/site/UseVehicle";
import { VehicleSelector } from "@/components/site/VehicleSelector";
import { requireCustomer } from "@/server/auth/session";
import { getVehicle, selectorData } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import { savedVehicles } from "@/server/db/schema";

export default async function Garage() {
  const c = await requireCustomer("/account/garage"), db = await getDb(), rows = await db.select().from(savedVehicles).where(eq(savedVehicles.customerId, c.id));
  const cars = (await Promise.all(rows.map(async (r) => ({ id: r.id, v: await getVehicle(db, r.vehicleId, r.trimId) })))).filter((x) => x.v);
  return <><h1 className="!text-5xl">Your vehicles</h1><ul className="mt-6">{cars.map(({ id, v }) => <li key={id} className="flex flex-wrap items-center justify-between gap-4 border-b border-edge py-4"><span className="text-lg font-semibold">{v!.label}{v!.trim ? `, ${v!.trim}` : ""}</span><span className="flex gap-4"><UseVehicle id={v!.id} trim={v!.trimId} /><form action={removeVehicle}><input type="hidden" name="id" value={id} /><button className="link min-h-10">Remove</button></form></span></li>)}</ul><div className="panel mt-8"><h2 className="mb-4 !text-2xl">Add a vehicle</h2><VehicleSelector key={rows.length} data={await selectorData(db)} current={null} garage button="Save vehicle" /></div></>;
}
