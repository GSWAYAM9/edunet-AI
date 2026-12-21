import { Tag } from "lucide-react";
import { query } from "@/lib/db";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { Empty, Field, FormPanel, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addOffer, deleteOffer } from "../../actions";
import { requireVendor } from "../guard";

export const metadata = { title: "Offers – Principals Connect AI" };

export default async function OffersPage() {
  const u = await requireVendor();
  const rows = await query<{ id: number; title: string; category: string; description: string; discount: string | null; valid_until: string | null; link: string | null; moderation: string; mod_reason: string | null; created_at: string; reached: number }>(
    `SELECT o.*, COALESCE((SELECT sum(reached) FROM vendor_promotions p WHERE p.offer_id=o.id),0)::int AS reached
     FROM vendor_offers o WHERE o.user_id=$1 ORDER BY o.created_at DESC`, [u.id]);
  return (
    <>
      <PageHeader icon={Tag} accent="bg-amber-500" title="Offers"
        subtitle="Discounts and special deals for schools. Offers show in the marketplace, and you can push one to matching schools from Reach Schools." />
      <FormPanel title="＋ Create an offer" action={addOffer} submit="Publish offer" open={rows.length === 0}>
        <Field label="Offer title *" full><input name="title" required maxLength={140} className="input" placeholder="e.g. 20% off smart classroom kits this term" /></Field>
        <Field label="Category *"><select name="category" required defaultValue={u.vendorCategory ?? undefined} className="input">{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Discount / headline"><input name="discount" maxLength={60} className="input" placeholder="e.g. 20% off · Free installation" /></Field>
        <Field label="Valid until"><input name="valid_until" type="date" className="input" /></Field>
        <Field label="Link (https://…)"><input name="link" type="url" className="input" placeholder="Product or brochure page" /></Field>
        <Field label="Details *" full><textarea name="description" required maxLength={2000} className="input min-h-24" placeholder="Who it's for, terms, how to claim…" /></Field>
      </FormPanel>
      {rows.length === 0 ? <Empty title="No offers yet" hint="Create your first offer above." /> : (
        <div className="card divide-y divide-ink-900/5">
          {rows.map((o) => {
            const expired = o.valid_until && new Date(o.valid_until) < new Date(new Date().toDateString());
            return (
              <div key={o.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{o.title}{o.discount ? <span className="ml-2 chip bg-gold-300/30">{o.discount}</span> : null}</p>
                  <p className="text-xs text-ink-900/50">{[o.category, o.valid_until && `valid till ${fmtDate(o.valid_until)}`, `created ${fmtDate(o.created_at)}`, o.reached ? `sent to ${o.reached} schools` : null].filter(Boolean).join(" · ")}</p>
                </div>
                {o.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review{o.mod_reason ? `: ${o.mod_reason}` : ""}</span>}
                {expired && <span className="chip">Expired</span>}
                <form action={deleteOffer}><input type="hidden" name="id" value={o.id} /><SubmitButton className="btn-ghost btn-sm">Delete</SubmitButton></form>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
