import { updateSettings } from "@/app/admin/actions";
import { dollars, grid, Head } from "@/components/admin/ui";
import { ActionForm, Field, Submit } from "@/components/ui/Form";
import { requireAdmin } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { getSettings } from "@/server/settings";

export default async function SettingsPage() {
  await requireAdmin("/admin/settings");
  const s = await getSettings(await getDb());
  return <><Head title="Settings" /><ActionForm action={updateSettings} className="grid max-w-4xl gap-10">
    <fieldset><legend className="mb-4 text-xl font-semibold">Design prices</legend><div className={grid}><Field label="Custom design fee ($)" name="customDesignFeeCents" defaultValue={dollars(s.customDesignFeeCents)} hint="Added once when we design it" /><Field label="Revisions included" name="customRevisionLimit" type="number" defaultValue={s.customRevisionLimit} /><Field label="Design studio fee ($)" name="studioFeeCents" defaultValue={dollars(s.studioFeeCents)} hint="Added to skins customers build themselves" /></div><p className="hint mt-3">Requests already made keep the fee and revisions they started with.</p></fieldset>
    <fieldset><legend className="mb-4 text-xl font-semibold">Contact</legend><div className={grid}><Field label="Email" name="contactEmail" type="email" defaultValue={s.contactEmail} /><Field label="Phone" name="contactPhone" defaultValue={s.contactPhone} /><Field label="Location" name="shopLocation" defaultValue={s.shopLocation} /></div></fieldset>
    <fieldset><legend className="mb-4 text-xl font-semibold">Social links</legend><div className="grid gap-4 sm:grid-cols-2">{([["instagram", "Instagram"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["youtube", "YouTube"]] as const).map(([k, l]) => <Field key={k} label={l} name={k} type="url" defaultValue={s[k]} placeholder="https://" />)}</div><p className="hint mt-3">Empty ones aren&apos;t shown.</p></fieldset>
    <Submit className="btn btn-volt justify-self-start">Save settings</Submit></ActionForm></>;
}
