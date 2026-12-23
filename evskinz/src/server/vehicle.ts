import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { isUuid } from "@/lib/art/doc";
import { getVehicle } from "./catalog";
import { getDb } from "./db/client";

export const VEHICLE_COOKIE = "evs_vehicle";
/** The vehicle picked in the selector, kept for the whole visit (and 180 days after) */
export const myVehicle = cache(async () => {
  const [id, trim] = ((await cookies()).get(VEHICLE_COOKIE)?.value ?? "").split(":");
  return isUuid(id) ? getVehicle(await getDb(), id, isUuid(trim) ? trim : null) : null;
});
