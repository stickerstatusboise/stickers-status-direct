import { stagesFor, STATUS, type OrderStatus } from "@/lib/status";

export function Tracker({ status, hasCustom, hasProof }: { status: OrderStatus; hasCustom: boolean; hasProof: boolean }) {
  if (status === "cancelled") return <p className="border-l-4 border-red-500 bg-coal p-4">This order was cancelled.</p>;
  const st = stagesFor({ hasCustom: hasCustom || status === "designing", hasProof: hasProof || status === "awaiting_approval" }), now = st.indexOf(status);
  return <div><ol className="grid lg:grid-flow-col lg:auto-cols-fr">{st.map((s, i) => (
    <li key={s} aria-current={i === now ? "step" : undefined} className="relative flex gap-4 pb-5 lg:block lg:pb-0 lg:pr-3">
      <span aria-hidden="true" className={`absolute left-[0.8rem] top-7 h-[calc(100%-1.75rem)] w-0.5 lg:left-8 lg:top-[0.8rem] lg:h-0.5 lg:w-[calc(100%-2rem)] ${i === st.length - 1 ? "hidden" : i < now ? "bg-volt" : "bg-edge"}`} />
      <span className={`grid size-7 shrink-0 place-items-center text-sm font-bold ${i < now ? "bg-volt text-jet" : i === now ? "bg-volt text-jet outline-2 outline-offset-4 outline-volt" : "bg-edge text-steel"}`}>{i < now ? "✓" : i + 1}</span>
      <span className={`lg:mt-3 lg:block lg:text-[0.92rem] lg:leading-tight ${i === now ? "font-semibold" : i < now ? "" : "text-steel"}`}>{STATUS[s].label}<span className="sr-only">{i < now ? ", done" : i === now ? ", current stage" : ""}</span></span>
    </li>))}</ol><p className="mt-4 text-lg lg:mt-6">{STATUS[status].note}</p></div>;
}
const LINKS: Record<string, string> = { ups: "https://www.ups.com/track?tracknum=", usps: "https://tools.usps.com/go/TrackConfirmAction?tLabels=", fedex: "https://www.fedex.com/fedextrack/?trknbr=" };
export function Tracking({ carrier, number }: { carrier: string | null; number: string | null }) {
  if (!number) return null;
  const u = LINKS[(carrier ?? "").toLowerCase().split(" ")[0]];
  return <p className="mt-3">{carrier}: {u ? <a className="link" href={u + encodeURIComponent(number)} rel="noopener">{number}</a> : number}</p>;
}
