import { Gift } from "lucide-react";
import { query } from "@/lib/db";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { Empty, Field, FormPanel, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addFreeItem, deleteFreeItem, setClaimStatus } from "../../actions";
import { requireVendor } from "../guard";

export const metadata = { title: "Free Items – Principals Connect AI" };

export default async function FreeItemsPage() {
  const u = await requireVendor();
  const items = await query<{ id: number; title: string; category: string; quantity: number; location: string | null; moderation: string; created_at: string }>(
    `SELECT * FROM free_items WHERE user_id=$1 ORDER BY created_at DESC`, [u.id]);
  const claims = await query<{ id: number; item_id: number; message: string | null; status: string; created_at: string; name: string; organization: string | null; city: string | null; email: string }>(
    `SELECT c.*, x.name, x.organization, x.city, x.email FROM free_item_claims c JOIN free_items i ON i.id=c.item_id JOIN "user" x ON x.id=c.user_id
     WHERE i.user_id=$1 ORDER BY c.created_at DESC`, [u.id]);
  return (
    <>
      <PageHeader icon={Gift} accent="bg-pink-500" title="Free Items"
        subtitle="Give samples, trial licences or surplus materials to schools. It's the friendliest way to start a relationship." />
      <FormPanel title="＋ Offer a free item" action={addFreeItem} submit="List free item" open={items.length === 0}>
        <Field label="Item *" full><input name="title" required maxLength={140} className="input" placeholder="e.g. 50 free STEM activity kits for Grade 6" /></Field>
        <Field label="Category *"><select name="category" required defaultValue={u.vendorCategory ?? undefined} className="input">{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Quantity available *"><input name="quantity" type="number" min={1} max={10000} defaultValue={1} required className="input" /></Field>
        <Field label="Available in"><input name="location" defaultValue={[u.city, u.country].filter(Boolean).join(", ")} className="input" /></Field>
        <Field label="Details *" full><textarea name="description" required maxLength={2000} className="input min-h-24" placeholder="What's included, eligibility, how it's delivered…" /></Field>
      </FormPanel>
      {items.length === 0 ? <Empty title="No free items listed" hint="List one above; schools can request it from the marketplace." /> : (
        <div className="space-y-4">
          {items.map((it) => {
            const cs = claims.filter((c) => c.item_id === it.id);
            const approved = cs.filter((c) => c.status === "approved").length;
            return (
              <div key={it.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold">{it.title}</h3>
                    <p className="text-xs text-ink-900/50">{it.category} · {approved}/{it.quantity} given · listed {fmtDate(it.created_at)}</p>
                  </div>
                  {it.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
                  <form action={deleteFreeItem}><input type="hidden" name="id" value={it.id} /><SubmitButton className="btn-ghost btn-sm">Delete</SubmitButton></form>
                </div>
                {cs.length === 0 ? <p className="mt-3 text-sm text-ink-900/55">No requests yet.</p> : (
                  <ul className="mt-3 divide-y divide-ink-900/5">
                    {cs.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">{c.organization ?? c.name} <span className="font-normal text-ink-900/55">· {c.name}{c.city ? `, ${c.city}` : ""} · {c.email}</span></p>
                          {c.message && <p className="text-sm text-ink-900/65">“{c.message}”</p>}
                        </div>
                        <span className="chip capitalize">{c.status}</span>
                        {c.status === "requested" && ["approved", "declined"].map((st) => (
                          <form key={st} action={setClaimStatus}>
                            <input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={st} />
                            <SubmitButton className={st === "approved" ? "btn-primary btn-sm" : "btn-ghost btn-sm"}>{st === "approved" ? "Approve" : "Decline"}</SubmitButton>
                          </form>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
