import { Star, Store } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addListing, createEnquiry } from "../actions";

export const metadata = { title: "Vendor Marketplace – Principals Connect AI" };
type SP = Promise<{ tab?: string; q?: string; category?: string }>;

export default async function VendorsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["browse", "quotes", "mine"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={Store} accent="bg-emerald-500" title="Vendor Marketplace"
        subtitle="Educational products, software and services. Request quotations directly from vendors." />
      <Tabs base="/dashboard/vendors" current={tab} tabs={[{ id: "browse", label: "Browse" }, { id: "quotes", label: "My quotation requests" }, { id: "mine", label: "My listings & leads" }]} />
      {tab === "browse" && <Browse userId={u.id} sp={sp} />}
      {tab === "quotes" && <Quotes userId={u.id} />}
      {tab === "mine" && <Mine userId={u.id} org={u.organization ?? ""} country={u.country ?? ""} />}
    </>
  );
}

async function Browse({ userId, sp }: { userId: string; sp: { q?: string; category?: string } }) {
  const params: unknown[] = [userId];
  const where: string[] = [];
  if (sp.q) { params.push(`%${sp.q}%`); const p = `$${params.length}`; where.push(`(v.company ILIKE ${p} OR v.title ILIKE ${p} OR v.description ILIKE ${p})`); }
  if (sp.category) { params.push(sp.category); where.push(`v.category = $${params.length}`); }
  const rows = await query<{ id: number; company: string; category: string; title: string; description: string; price_range: string | null; country: string | null; rating: string | null; requested: boolean; mine: boolean }>(
    `SELECT v.*, EXISTS (SELECT 1 FROM enquiries e WHERE e.item_type='quote' AND e.item_id=v.id AND e.user_id=$1) AS requested, (v.user_id=$1) AS mine
     FROM vendor_listings v ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY v.rating DESC NULLS LAST, v.created_at DESC LIMIT 100`, params);
  return (
    <>
      <FilterBar>
        <input name="q" defaultValue={sp.q} placeholder="Search products, services, companies" className="input min-w-52 flex-1" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </FilterBar>
      {rows.length === 0 ? <Empty title={sp.q || sp.category ? "No vendors match" : "No vendors listed yet"} hint="Education vendors can list products from the “My listings & leads” tab." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((v) => (
            <article key={v.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="chip">{v.category}</span>
                  <h3 className="mt-2 font-bold leading-snug">{v.title}</h3>
                  <p className="text-sm text-ink-900/60">{v.company}{v.country ? ` · ${v.country}` : ""}</p>
                </div>
                {v.rating && <span className="flex items-center gap-1 text-sm font-semibold"><Star size={14} className="fill-gold-500 text-gold-500" />{Number(v.rating).toFixed(1)}</span>}
              </div>
              <p className="mt-3 text-sm text-ink-900/70">{v.description}</p>
              {v.price_range && <p className="mt-3 text-sm font-semibold text-emerald-700">{v.price_range}</p>}
              <div className="mt-auto pt-4">
                {v.mine ? <span className="chip">Your listing</span> : v.requested ? <span className="chip bg-emerald-50 text-emerald-700">✓ Quotation requested</span> : (
                  <details>
                    <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Request quotation</summary>
                    <form action={createEnquiry} className="mt-3 grid gap-2 sm:grid-cols-2">
                      <input type="hidden" name="item_type" value="quote" />
                      <input type="hidden" name="item_id" value={v.id} />
                      <input name="quantity" placeholder="Quantity / students" className="input" />
                      <input name="budget" placeholder="Budget (optional)" className="input" />
                      <textarea name="details" required placeholder="Describe your requirement…" className="input min-h-20 sm:col-span-2" />
                      <div className="sm:col-span-2"><SubmitButton>Send request</SubmitButton></div>
                    </form>
                  </details>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

async function Quotes({ userId }: { userId: string }) {
  const rows = await query<{ id: number; details: string | null; meta: Record<string, string>; status: string; created_at: string; title: string; company: string }>(
    `SELECT e.id, e.details, e.meta, e.status, e.created_at, v.title, v.company FROM enquiries e
     JOIN vendor_listings v ON v.id=e.item_id WHERE e.item_type='quote' AND e.user_id=$1 ORDER BY e.created_at DESC`, [userId]);
  if (!rows.length) return <Empty title="No quotation requests yet" hint="Browse vendors and request a quotation in one click." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((r) => (
        <div key={r.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{r.title} <span className="font-normal text-ink-900/55">· {r.company}</span></p>
            <span className="chip capitalize">{r.status}</span>
          </div>
          <p className="mt-1 text-sm text-ink-900/65">{r.details}</p>
          <p className="mt-1 text-xs text-ink-900/45">{[r.meta.quantity && `Qty: ${r.meta.quantity}`, r.meta.budget && `Budget: ${r.meta.budget}`, fmtDate(r.created_at)].filter(Boolean).join(" · ")}</p>
        </div>
      ))}
    </div>
  );
}

async function Mine({ userId, org, country }: { userId: string; org: string; country: string }) {
  const leads = await query<{ id: number; details: string | null; meta: Record<string, string>; created_at: string; title: string; name: string; email: string; organization: string | null; city: string | null }>(
    `SELECT e.id, e.details, e.meta, e.created_at, v.title, u.name, u.email, u.organization, u.city FROM enquiries e
     JOIN vendor_listings v ON v.id=e.item_id JOIN "user" u ON u.id=e.user_id
     WHERE e.item_type='quote' AND v.user_id=$1 ORDER BY e.created_at DESC`, [userId]);
  const listings = await query<{ id: number; title: string; category: string }>(`SELECT id, title, category FROM vendor_listings WHERE user_id=$1 ORDER BY created_at DESC`, [userId]);
  return (
    <>
      <FormPanel title="＋ List a product or service" action={addListing} submit="Publish listing" open={listings.length === 0}>
        <Field label="Company *"><input name="company" required defaultValue={org} className="input" /></Field>
        <Field label="Category *"><select name="category" required className="input">{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Listing title *" full><input name="title" required className="input" placeholder="e.g. Cloud ERP for K-12 schools" /></Field>
        <Field label="Price range"><input name="price_range" className="input" placeholder="e.g. ₹50 per student / year" /></Field>
        <Field label="Country"><input name="country" defaultValue={country} className="input" /></Field>
        <Field label="Description *" full><textarea name="description" required className="input min-h-24" /></Field>
      </FormPanel>
      <h2 className="mb-3 font-bold">Your listings ({listings.length})</h2>
      {listings.length > 0 && <div className="mb-8 flex flex-wrap gap-2">{listings.map((l) => <span key={l.id} className="chip">{l.title} · {l.category}</span>)}</div>}
      <h2 className="mb-3 font-bold">Quotation requests received ({leads.length})</h2>
      {leads.length === 0 ? <Empty title="No leads yet" hint="Schools that request a quotation on your listings will appear here." /> : (
        <div className="card divide-y divide-ink-900/5">
          {leads.map((l) => (
            <div key={l.id} className="p-4">
              <p className="font-semibold">{l.name} <span className="font-normal text-ink-900/55">· {l.organization ?? ""} {l.city ? `(${l.city})` : ""} · {l.email}</span></p>
              <p className="text-xs text-ink-900/50">For: {l.title} · {fmtDate(l.created_at)}</p>
              <p className="mt-1 text-sm text-ink-900/70">{l.details}</p>
              <p className="text-xs text-ink-900/50">{[l.meta.quantity && `Qty: ${l.meta.quantity}`, l.meta.budget && `Budget: ${l.meta.budget}`].filter(Boolean).join(" · ")}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
