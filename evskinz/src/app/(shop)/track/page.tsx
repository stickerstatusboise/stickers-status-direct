import type { Metadata } from "next";
import { TrackForm } from "@/components/order/TrackForm";
export const metadata: Metadata = { title: "Track an order", alternates: { canonical: "/track" } };
export default async function Track({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) { return <div className="wrap py-12"><h1>Track an order</h1><p className="mt-3 text-lg text-[#d6d6d6]">Enter your order number and the email you used at checkout.</p><TrackForm number={String((await searchParams).order ?? "").slice(0, 20)} /></div>; }
