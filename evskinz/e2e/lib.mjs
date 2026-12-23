/** Shared helpers for the browser checks. They use the demo sign-ins, so run them against `npm run dev` with no keys set. */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const load = () => { for (const from of [import.meta.url, "/opt/"]) { try { return createRequire(from)("playwright"); } catch { /* try the next place */ } } throw new Error("Install Playwright first: npm i --no-save playwright && npx playwright install chromium"); };
export const BASE = process.env.BASE_URL ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE)) throw new Error("These checks place orders and edit the catalog. Only run them on localhost.");
export const SHOTS = "e2e/shots";
mkdirSync(SHOTS, { recursive: true });

export async function start() {
  const { chromium } = load(), browser = await chromium.launch(), problems = [];
  const open = async (viewport = { width: 1360, height: 850 }) => {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (e) => problems.push(`${page.url()} page error: ${e.message.slice(0, 300)}`));
    page.on("console", (c) => c.type() === "error" && problems.push(`${page.url()} console: ${c.text().replace(/\s+/g, " ").slice(0, 200)} ${(c.text().match(/^\s*[+-] .*$/gm) ?? []).slice(0, 6).join(" | ")}`));
    page.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()} ${r.url()}`));
    return page;
  };
  const step = async (name, page, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, e.message.slice(0, 600)); await page.screenshot({ path: `${SHOTS}/fail.png` }); await browser.close(); process.exit(1); } };
  const end = async () => { await browser.close(); for (const p of new Set(problems)) console.log("PROBLEM", p); if (problems.length) process.exit(1); };
  return { browser, open, step, end, problems };
}
export const signIn = async (page, who, next) => { await page.goto(`${BASE}/login?next=${next}`); await page.getByRole("button", { name: `Continue as demo ${who}` }).click(); await page.waitForURL((u) => u.pathname === next); };
