# EVSkinz

The EVSkinz.com store: precision-cut vinyl skins for frunks, B-pillars and door jambs. Customers buy a library design, request a custom one, or build their own in the design studio. Staff run everything from `/admin`.

Built with Next.js, TypeScript, Tailwind, Postgres (Supabase), Drizzle and Stripe. This folder is a complete app. It shares nothing with the Sticker Status Direct app in the parent folder and can be moved to its own repository as is.

## Try it on your computer

You need Node 22 or newer.

```bash
cd evskinz
npm install
npm run dev
```

Open http://localhost:3000. With no settings at all you get a private demo database (in `.data/`), demo sign-ins on the login page (admin, production, customer) and a simulated checkout that charges nothing. Delete `.data/` to start over. None of this exists in a production build.

## Going live

1. **Supabase**: create a project. Copy the transaction pooler address, the project URL, the anon key and the service role key.
   In Authentication → URL Configuration, set your site address and add `https://YOUR-DOMAIN/auth/callback` as a redirect address. In Authentication → SMTP, connect your own email sender, because Supabase's built-in one only sends a few emails an hour.
2. **Stripe**: copy your secret key. Add a webhook for `https://YOUR-DOMAIN/api/stripe/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then copy its signing secret. Start with test keys (`sk_test_`). Apple Pay, Google Pay and Link are switched on in Stripe, not here.
3. **Resend** (order emails): verify your domain and create an API key.
4. **Vercel**: import the repository, set **Root Directory** to `evskinz`, and add the variables from `.env.example`. Set `SEED_CATALOG=true` for the first deploy to load the starting catalog.
5. Sign in with the `ADMIN_EMAIL` address. That account becomes the first admin.
6. The dashboard lists anything that's still not connected.

Before you accept real cards:

- Replace the demo templates (see below). Demo products **can't** be bought with a live Stripe key.
- Check prices, material specs, install times and shipping rates in the admin. They're placeholders.
- Check the Tesla model years and generations under Vehicles.
- Have the privacy, terms and shipping pages reviewed. They're drafts in `src/app/(shop)/`.
- Print and cut one real order's download on your own printer and cutter.

| Variable | Without it |
|---|---|
| `DATABASE_URL` | The live site won't start |
| Supabase URL, anon and service role keys | No sign-in, no uploads |
| `ADMIN_EMAIL` | Nobody can open the admin |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Checkout is closed |
| `RESEND_API_KEY`, `EMAIL_FROM` | Emails are written to Admin → Inbox but not sent |
| `NEXT_PUBLIC_SITE_URL` | Links in emails and search results use the Vercel address |
| `CRON_SECRET` | No cart reminders |
| `STRIPE_TAX_ENABLED`, GA and Meta IDs | Sales tax or tracking stays off |

## Database

- The tables are defined in `src/server/db/schema.ts`. After changing it, run `npm run db:generate` and commit the new file in `drizzle/`.
- Production deploys apply new migrations by themselves (`scripts/deploy-db.ts`). Preview deploys never touch the database.
- By hand, with `.env.local` filled in: `npm run db:migrate` updates the tables, `npm run db:seed` loads the starting catalog into an empty database.
- The database itself refuses to change an approved template or an approved proof (`drizzle/0001_rules.sql`).
- Row-level security is on for every table with no public access. Only the server reads the data, and it checks who's asking.

## Everyday jobs in the admin

### Add a vehicle
Vehicles → pick or add the manufacturer → add the model → add its years. Use the generation field when the shape changed. New years aren't for sale until you confirm a fit.

### Add a product and template
1. Products → **Add product** (one location on one model).
2. On the product, **Add template**.
3. In Illustrator, name the objects and export as SVG:
   - `cut-<piece>` for each cut line, such as `cut-driver` and `cut-passenger`
   - `opening-<piece>-<name>` for each hole, such as `opening-driver-camera`
4. Upload the SVG and type the **real width of the whole artboard**. Bleed and safe zones are made for you. You can attach your own cut file too.
5. Check the measurements, then **Approve and lock**. Changing the shape later means uploading a new version.
6. Test-fit each model year and mark it **Confirmed**. Only confirmed years can be bought.
7. On the product, add options (complete kit, driver side only…), photos and install steps. Untick "Demonstration product" if it's ticked, then tick **Show in the shop**.

To replace a demo template, add your own to the same product and confirm the years. Yours takes over from the demo for each year you confirm.

### Add designs
Designs → **Add design** for one, or **Upload many** for a batch. Each needs a note of who made it or its license before it can be published. Each design can have several colors, and its size, position and angle can be adjusted per template. Seasonal collections take a start and end date.

### Make an order
Orders → open the order → **Download ZIP**. Each item has:

| File | What it is |
|---|---|
| `…-PRINT.svg` | Artwork with bleed |
| `…-CUT.svg` | Cut paths only |
| `…-LAYERED.svg` | Both, on named layers |
| `…-PRINT+CUT.pdf` | Page 1 art and cut lines, page 2 cut lines. Cut lines use the spot color `CutContour` |
| `…-TEMPLATE.svg` | Cut, bleed and safe lines |
| folders | Original uploads, references, approved proof, your final art |

Everything is real size, and text is already outlines. Colors are RGB. **These files haven't been tested with any RIP or cutter yet.** Open them in Illustrator first.

Custom designs can't enter production until the customer approves a proof. Upload the finished artwork as the print-ready file: the ZIP doesn't draw it for you.

## Not included yet

- **AI artwork**: limits, moderation and credits are built (`src/server/ai`), but no image service is connected, so customers don't see it.
- **Newsletters**: the site collects signups and exports them as CSV.
- **Shipping labels**: staff type in the carrier and tracking number.
- **Photos on real cars**: until you upload photos, the shop shows labeled illustrations. The preview on the car is an illustration too.

## For developers

```bash
npm run lint
npm run typecheck
npm test            # rules, prices, orders, exports (in-memory Postgres)
npm run test:e2e    # browser checks; needs `npm run dev` running and Playwright installed
```

| Where | What |
|---|---|
| `src/lib/art` | The artwork document, patterns, template import, geometry. One renderer draws the studio, previews and print files |
| `src/lib/pricing.ts` | The whole price formula |
| `src/server` | Everything that reads or writes data |
| `src/server/catalog.ts` | The fitment rule: published product + approved template + confirmed year |
| `src/app/admin` | Admin pages and `actions.ts` |
| `src/components/studio` | The design studio |
