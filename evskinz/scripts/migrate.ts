/** npm run db:migrate: creates or updates the tables in DATABASE_URL. Never touches your data. */
import { run, withDb } from "./connect";

run(async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  await withDb(process.env.DATABASE_URL, async () => {});
});
