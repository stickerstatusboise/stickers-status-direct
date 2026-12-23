"use client";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toggleFavorite } from "@/app/actions";

export function FavoriteButton({ id, name, on: initial }: { id: string; name: string; on: boolean }) {
  const [saved, setSaved] = useState(initial), [on, setOn] = useOptimistic(saved), [, start] = useTransition(), router = useRouter(), path = usePathname();
  return (
    <button type="button" aria-pressed={on} aria-label={`Save ${name} to favorites`} className="absolute right-3 top-3 z-10 grid size-11 place-items-center bg-jet/80 hover:text-volt"
      onClick={() => start(async () => { setOn(!on); const r = await toggleFavorite(id); if (r.signIn) router.push(`/login?next=${encodeURIComponent(path)}`); else if (r.on !== undefined) setSaved(r.on); })}>
      <svg viewBox="0 0 24 24" className={`size-5 ${on ? "text-volt" : ""}`} fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20.5 4.2 12.7a5 5 0 0 1 7.1-7l.7.7.7-.7a5 5 0 0 1 7.1 7z" /></svg>
    </button>
  );
}
