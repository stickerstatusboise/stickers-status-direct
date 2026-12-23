import { asc } from "drizzle-orm";
import { saveLocation } from "@/app/admin/actions";
import { grid, Head, New, Row } from "@/components/admin/ui";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { FilePicker } from "@/components/ui/FilePicker";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import * as t from "@/server/db/schema";

const LABEL = { active: "For sale", coming_soon: "Coming soon", hidden: "Hidden" };
const F = ({ l }: { l?: t.Location }) => { const k = l?.id ?? "new"; return <ActionForm action={saveLocation} clear={!l} className="grid gap-4"><input type="hidden" name="id" value={l?.id ?? ""} /><div className={grid}><Field id={`n${k}`} label="Name" name="name" defaultValue={l?.name} placeholder="Charge port skins" required /><Field id={`g${k}`} label="Product name" name="singular" defaultValue={l?.singular} placeholder="Charge port skin" required /><Field id={`s${k}`} label="Web address" name="slug" defaultValue={l?.slug} hint="Leave empty to use the name" /><Field id={`t${k}`} as="select" label="In the shop" name="status" defaultValue={l?.status ?? "coming_soon"}>{Object.entries(LABEL).map(([v, x]) => <option key={v} value={v}>{x}</option>)}</Field><Field id={`c${k}`} as="select" label="Stand-in illustration" name="scene" defaultValue={l?.scene ?? "exterior"} hint="Used until you add a photo">{["frunk", "b-pillar", "door-jamb", "interior", "exterior"].map((v) => <option key={v}>{v}</option>)}</Field><Field id={`o${k}`} label="Order" name="sort" type="number" defaultValue={l?.sort ?? 0} /></div><Field id={`a${k}`} label="Tagline" name="tagline" defaultValue={l?.tagline} /><Field id={`d${k}`} as="textarea" label="Description" name="description" defaultValue={l?.description} /><FilePicker name="photo" purpose="photo" label={l?.photoFileId ? "Replace photo" : "Photo"} accept=".png,.jpg,.jpeg,.webp" /><Submit className="btn btn-volt btn-sm justify-self-start">Save location</Submit></ActionForm>; };
export default async function Locations() {
  await requireAdmin("/admin/locations");
  const rows = await (await getDb()).select().from(t.locations).orderBy(asc(t.locations.sort));
  return <><Head title="Locations">The parts of the car you make skins for.</Head><New label="Add location"><F /></New>{rows.map((l) => <Row key={l.id} title={l.name} meta={l.tagline} tags={<span className={`tag ${l.status === "active" ? "tag-volt" : ""}`}>{LABEL[l.status]}</span>}><F l={l} /></Row>)}</>;
}
