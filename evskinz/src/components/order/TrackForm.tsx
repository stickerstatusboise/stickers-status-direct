"use client";
import Link from "next/link";
import { useActionState } from "react";
import { findOrder } from "@/app/actions";
import { Field, Submit } from "../ui/Form";
import { Tracker, Tracking } from "./Tracker";

export function TrackForm({ number }: { number: string }) {
  const [s, run] = useActionState(findOrder, {} as Awaited<ReturnType<typeof findOrder>>);
  return <><form action={run} className="mt-8 grid max-w-3xl items-end gap-4 sm:grid-cols-[1fr_1fr_auto]"><Field label="Order number" name="number" placeholder="EVS-10001" defaultValue={s.view?.number ?? number} required /><Field label="Email" name="email" type="email" autoComplete="email" required /><Submit>Find order</Submit></form>
    <div aria-live="polite" className="mt-8">{s.error && <p className="border-l-4 border-red-500 pl-3">{s.error}</p>}{s.view && <div className="panel"><h2 className="mb-6 !text-3xl">{s.view.number}</h2><Tracker {...s.view} /><Tracking carrier={s.view.carrier} number={s.view.tracking} /><ul className="mt-5 border-t border-edge pt-4">{s.view.items.map((i, n) => <li key={n}>{i}</li>)}</ul>{s.view.hasProof && <p className="mt-4"><Link href={`/login?next=/account/orders/${s.view.number}`} className="link">Sign in</Link> to see and approve your proof.</p>}</div>}</div></>;
}
