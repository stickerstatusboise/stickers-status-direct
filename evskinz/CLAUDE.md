@AGENTS.md

# EVSkinz

Own app in its own folder; nothing here is shared with the parent Sticker Status Direct app. Read `README.md` first.

- Lengths are millimetres, money is cents. Prices, fitment and discounts are always worked out on the server.
- A product is only for sale for a year when it is published, its template version is approved and that year's fitment is verified (`src/server/catalog.ts`).
- Approved template versions and approved proofs never change. Make a new version.
- `renderDoc` draws the studio, the previews and the print files. Don't add a second renderer.
- Every action in `src/app/admin/actions.ts` checks the role itself.
- No invented reviews, statistics or specs. Label placeholders. Hide features whose service isn't connected.
- Before calling a step done: `npm run lint`, `npm run typecheck`, `npm test`, and `npm run test:e2e` for UI changes.
