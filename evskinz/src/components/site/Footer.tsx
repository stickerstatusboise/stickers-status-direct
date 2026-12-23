import Link from "next/link";
import type { Settings } from "@/server/settings";
import { subscribe } from "@/app/actions";
import { ActionForm, Submit } from "../ui/Form";
import { Logo } from "./Logo";

const COLS: [string, [string, string][]][] = [
  ["Shop", [["/shop", "By vehicle"], ["/locations", "By location"], ["/designs", "Design collections"], ["/create", "Create your own"], ["/custom", "Request a custom design"]]],
  ["Help", [["/installation", "Installation guides"], ["/faq", "FAQ"], ["/track", "Track an order"], ["/shipping-returns", "Shipping and returns"], ["/contact", "Contact"]]],
  ["EVSkinz", [["/about", "About us"], ["/gallery", "Vehicle gallery"], ["/privacy", "Privacy policy"], ["/terms", "Terms and conditions"]]],
];
export function Footer({ s }: { s: Settings }) {
  const social = ([["Instagram", s.instagram], ["Facebook", s.facebook], ["TikTok", s.tiktok], ["YouTube", s.youtube]] as const).filter(([, u]) => /^https:\/\//.test(u));
  return (
    <footer className="border-t border-edge bg-pit">
      <div className="wrap grid gap-12 py-14 lg:grid-cols-[1.4fr_2fr]">
        <div>
          <Logo className="text-4xl" />
          <p className="mt-3 text-steel">Electrify Your Ride.</p>
          <ActionForm action={subscribe} className="mt-6 max-w-md" clear hideOnOk>
            <label htmlFor="news" className="label">New designs and fitments, by email</label>
            <div className="flex gap-2"><input type="hidden" name="source" value="footer" /><input id="news" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="field" /><Submit>Sign up</Submit></div>
          </ActionForm>
          {social.length > 0 && <ul className="mt-6 flex flex-wrap gap-5">{social.map(([n, u]) => <li key={n}><a href={u} className="link" rel="noopener">{n}</a></li>)}</ul>}
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">{COLS.map(([h, ls]) => <div key={h}><h2 className="!text-xl">{h}</h2><ul className="mt-2">{ls.map(([u, l]) => <li key={u}><Link href={u} className="inline-block py-1.5 text-[#cfcfcf] hover:text-volt">{l}</Link></li>)}</ul></div>)}</div>
      </div>
      <div className="wrap border-t border-edge py-6 text-sm leading-relaxed text-steel">
        <p>EVSkinz is an independent aftermarket company. We are not affiliated with, endorsed by, or sponsored by Tesla, Inc. or any other vehicle manufacturer. Vehicle names are trademarks of their owners and are used only to describe fitment.</p>
        <p className="mt-2">© {new Date().getFullYear()} EVSkinz{s.shopLocation ? `. Made in ${s.shopLocation}.` : ""}</p>
      </div>
    </footer>
  );
}
