import { asc } from "drizzle-orm";
import { saveCollection } from "@/app/admin/actions";
import { grid, Head, New, Row } from "@/components/admin/ui";
import { ActionForm, Check, Field, Submit } from "@/components/ui/Form";
import { day } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { inSeason } from "@/server/catalog";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

type C = typeof t.collections.$inferSelect;
const F = ({ c }: { c?: C }) => { const k = c?.id ?? "new"; return <ActionForm action={saveCollection} clear={!c} className="grid gap-4"><input type="hidden" name="id" value={c?.id ?? ""} /><div className={grid}><Field id={`n${k}`} label="Name" name="name" defaultValue={c?.name} required /><Field id={`s${k}`} label="Web address" name="slug" defaultValue={c?.slug} hint="Leave empty to use the name" /><Field id={`o${k}`} label="Order" name="sort" type="number" defaultValue={c?.sort ?? 0} /></div><Field id={`d${k}`} label="Description" name="description" defaultValue={c?.description} /><div className="grid gap-4 sm:grid-cols-2"><Field id={`a${k}`} label="Show from" name="startsOn" type="date" defaultValue={c?.startsOn ?? ""} /><Field id={`e${k}`} label="Show until" name="endsOn" type="date" defaultValue={c?.endsOn ?? ""} /></div><p className="hint">For seasonal collections. Leave both empty to show it all year. Designs that are only in this collection appear and disappear with it.</p><Check name="active" label="On" defaultChecked={c?.active ?? true} /><Submit className="btn btn-volt btn-sm justify-self-start">Save collection</Submit></ActionForm>; };
export default async function Collections() {
  await requireAdmin("/admin/collections");
  const db = await getDb(), [cols, links] = await Promise.all([db.select().from(t.collections).orderBy(asc(t.collections.sort)), db.select().from(t.designCollections)]), noon = "T12:00:00Z";
  return <><Head title="Collections" /><New label="Add collection"><F /></New>{cols.map((c) => <Row key={c.id} title={c.name} meta={`${links.filter((l) => l.collectionId === c.id).length} designs${c.startsOn || c.endsOn ? `. ${c.startsOn ? `From ${day(c.startsOn + noon)}` : ""}${c.endsOn ? ` until ${day(c.endsOn + noon)}` : ""}` : ""}`} tags={!c.active ? <span className="tag">Off</span> : !inSeason(c) ? <span className="tag">Out of season</span> : null}><F c={c} /></Row>)}</>;
}
