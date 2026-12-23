"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setVehicle } from "@/app/actions";
export function UseVehicle({ id, trim }: { id: string; trim: string | null }) { const r = useRouter(), [p, start] = useTransition(); return <button className="btn btn-volt btn-sm" disabled={p} onClick={() => start(async () => { await setVehicle(id, trim); r.push("/shop"); })}>Shop for this one</button>; }
