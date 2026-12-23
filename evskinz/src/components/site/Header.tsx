"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { clearVehicle } from "@/app/actions";
import type { SelectorData, Vehicle } from "@/server/catalog";
import { Logo } from "./Logo";
import { VehicleSelector } from "./VehicleSelector";

const NAV = [["/shop", "Shop"], ["/locations", "Locations"], ["/designs", "Designs"], ["/create", "Create your own"], ["/custom", "Custom design"]];

export function Header({ data, vehicle, cart, user }: { data: SelectorData; vehicle: Vehicle | null; cart: number; user: { staff: boolean } | null }) {
  const path = usePathname(), dlg = useRef<HTMLDialogElement>(null), [menu, setMenu] = useState(false);
  const account = [user ? ["/account", "Account"] : ["/login", "Sign in"], ...(user?.staff ? [["/admin", "Admin"]] : [])];
  const pick = <button type="button" onClick={() => { setMenu(false); dlg.current?.showModal(); }} className="flex min-h-11 max-w-[15rem] items-center gap-2 border border-edge px-3 text-left text-[0.95rem] leading-tight hover:border-volt"><svg viewBox="0 0 24 14" className="h-3.5 shrink-0 text-volt" aria-hidden="true"><path fill="currentColor" d="M1 9c0-2 1.5-2.6 4-3l4-4c1-1 2-1.4 4-1.4 3 0 4.5 1 6 3l1 1.6c2 .4 3 1.2 3 3V11h-2.2a2.6 2.6 0 0 0-5.1 0H8.3a2.6 2.6 0 0 0-5.1 0H1z" /></svg><span className="truncate">{vehicle ? `${vehicle.year} ${vehicle.model}` : "Pick your vehicle"}</span></button>;
  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-jet/95 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-volt focus:p-3 focus:text-jet">Skip to content</a>
      <div className="wrap flex h-16 items-center gap-6">
        <Link href="/" aria-label="EVSkinz home"><Logo /></Link>
        <nav aria-label="Main" className="hidden gap-6 lg:flex">{NAV.map(([h, l]) => <Link key={h} href={h} aria-current={path.startsWith(h) ? "page" : undefined} className="border-b-2 border-transparent py-1 font-semibold hover:text-volt aria-[current]:border-volt">{l}</Link>)}</nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          <div className="hidden sm:block">{pick}</div>
          <span className="hidden gap-4 lg:flex">{account.map(([h, l]) => <Link key={h} href={h} className="font-semibold hover:text-volt">{l}</Link>)}</span>
          <Link href="/cart" className="flex min-h-11 items-center gap-2 font-semibold hover:text-volt">Cart<span className={`min-w-6 px-1.5 text-center text-sm ${cart ? "bg-volt text-jet" : "bg-edge"}`}>{cart}<span className="sr-only"> items</span></span></Link>
          <button type="button" className="min-h-11 px-1 font-semibold lg:hidden" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>{menu ? "Close" : "Menu"}</button>
        </div>
      </div>
      {menu && <nav id="menu" aria-label="Mobile" className="wrap grid max-h-[calc(100dvh-4rem)] overflow-auto border-t border-edge pb-6 lg:hidden"><div className="py-4 sm:hidden">{pick}</div>{[...NAV, ["/gallery", "Gallery"], ["/installation", "Installation guides"], ["/track", "Track an order"], ...account].map(([h, l]) => <Link key={h} href={h} onClick={() => setMenu(false)} className="border-b border-edge py-3 font-display text-2xl uppercase">{l}</Link>)}</nav>}
      <dialog ref={dlg} aria-label="Pick your vehicle" className="w-[min(30rem,calc(100vw-2rem))] bg-coal p-6">
        <div className="mb-5 flex items-start justify-between gap-4"><h2 className="!text-3xl">Your vehicle</h2><button type="button" className="link" onClick={() => dlg.current?.close()}>Close</button></div>
        {vehicle && <p className="mb-4">Showing skins for <strong>{vehicle.label}{vehicle.trim ? `, ${vehicle.trim}` : ""}</strong>. <button type="button" className="link" onClick={() => { void clearVehicle(); dlg.current?.close(); }}>Clear</button></p>}
        <VehicleSelector key={vehicle?.id} data={data} current={vehicle} stacked then="/shop" onDone={() => dlg.current?.close()} />
      </dialog>
    </header>
  );
}
