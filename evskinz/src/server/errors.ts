/** An error whose message is written for the person using the site. Anything else is shown as a generic message. */
export class UserError extends Error {}
export function friendly(e: unknown): string {
  if (e instanceof UserError) return e.message;
  // Next.js uses thrown errors for redirect() and notFound(); let those through
  if (typeof (e as { digest?: unknown })?.digest === "string") throw e;
  console.error(e);
  return "Something went wrong on our side. Please try again.";
}
