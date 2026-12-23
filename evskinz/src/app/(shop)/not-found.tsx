import Link from "next/link";
export default function NotFound() { return <div className="wrap band"><h1>Nothing here</h1><p className="mt-4 text-lg">This page moved, or never existed.</p><div className="mt-6 flex gap-3"><Link href="/shop" className="btn btn-volt">Shop your vehicle</Link><Link href="/designs" className="btn btn-line">Browse designs</Link></div></div>; }
