import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/saira-condensed/latin-800.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { siteUrl } from "@/server/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "EVSkinz | Custom skins for your electric vehicle", template: "%s | EVSkinz" },
  description: "Precision-cut vinyl skins for the parts of your EV nobody else customizes: frunk trim, B-pillars and door jambs. Pick a design, request one, or build your own.",
  openGraph: { siteName: "EVSkinz", type: "website" },
};
export const viewport: Viewport = { themeColor: "#080808" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
