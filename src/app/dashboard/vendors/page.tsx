import Link from "next/link";
import { ExternalLink, Gift, Star, Store, Tag } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addListing, claimFreeItem, createEnquiry, deleteListing } from "../actions";

export const metadata = { title: "Vendor Marketplace – Principals Connect AI" };
type SP = Promise<{ tab?: string; q?: string; category?: string }>;

export default async function VendorsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["browse", "offers", "free", "quotes", "mine"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  const isVendor = u.role === "vendor";
  return (
    <>
      <PageHeader icon={Store} accent="bg-emerald-500" title="Vendor Marketplace"
        subtitle="Educational products, software and services. Request quotations directly from vendors." />
      {!isVendor && (
        <p className="mb-5 rounded-2xl bg-emerald-50 px-5 py-3 text-sm text-emerald-900">
          ✨ Need something specific? <Link href="/dashboard/requirements" className="font-semibold underline">Post a requirement</Link> and the Vendor Matching AI sends it to the right suppliers, who reply with quotations.
        </p>
      )}
      <Tabs base="/dashboard/vendors" current={tab} tabs={[
        { id: "browse", label: "Browse" }, { id: "offers", label: "Offers" }, { id: "free", label: "Free items" },
        ...(isVendor ? [] : [{ id: "quotes", label: "My quotation requests" }]),
        { id: "mine", label: isVendor ? "My products & leads" : "My listings & leads" },
      ]} />
      {tab === "browse" && <Browse userId={u.id} sp={sp} />}
      {tab === "offers" && <Offers />}
      {tab === "free" && <Free userId={u.id} />}
      {tab === "quotes" && <Quotes userId={u.id} />}
      {tab === "mine" && <Mine userId={u.id} org={u.organization ?? ""} country={u.country ?? ""} />}
    </>
  );
}

async function Browse({ userId, sp }: { userId: string; sp: { q?: string; category?: string } }) {
  const params: unknown[] = [userId];
  const where: string[] = ["(v.moderation='ok' OR v.user_id=$1)"];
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
  const listings = await query<{ id: number; title: string; category: string; moderation: string }>(`SELECT id, title, category, moderation FROM vendor_listings WHERE user_id=$1 ORDER BY created_at DESC`, [userId]);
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
      {listings.length > 0 && (
        <div className="card mb-8 divide-y divide-ink-900/5">
          {listings.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <p className="min-w-0 flex-1 text-sm font-semibold">{l.title} <span className="font-normal text-ink-900/55">· {l.category}</span></p>
              {l.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
              <form action={deleteListing}><input type="hidden" name="id" value={l.id} /><SubmitButton className="btn-ghost btn-sm">Remove</SubmitButton></form>
            </div>
          ))}
        </div>
      )}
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

async function Offers() {
  const rows = await query<{ id: number; title: string; category: string; description: string; discount: string | null; valid_until: string | null; link: string | null; company: string | null; vendor: string; vendor_id: string }>(
    `SELECT o.*, u.organization AS company, u.name AS vendor, u.id AS vendor_id FROM vendor_offers o JOIN "user" u ON u.id=o.user_id
     WHERE o.moderation='ok' AND (o.valid_until IS NULL OR o.valid_until >= CURRENT_DATE) ORDER BY o.created_at DESC LIMIT 100`);
  if (!rows.length) return <Empty title="No offers right now" hint="Vendors' discounts and special offers for schools appear here." />;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((o) => (
        <article key={o.id} className="card flex flex-col p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip"><Tag size={12} /> {o.category}</span>
            {o.discount && <span className="chip bg-gold-300/30 font-semibold text-ink-900">{o.discount}</span>}
          </div>
          <h3 className="mt-2 font-bold">{o.title}</h3>
          <p className="text-sm text-ink-900/60">{o.company ?? o.vendor}{o.valid_until ? ` · valid till ${fmtDate(o.valid_until)}` : ""}</p>
          <p className="mt-3 text-sm text-ink-900/70">{o.description}</p>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            <Link href={`/dashboard/network?tab=messages&with=${o.vendor_id}`} className="btn-primary btn-sm">Contact vendor</Link>
            {o.link && <a href={o.link} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost btn-sm">Details <ExternalLink size={12} /></a>}
          </div>
        </article>
      ))}
    </div>
  );
}

async function Free({ userId }: { userId: string }) {
  const rows = await query<{ id: number; title: string; category: string; description: string; quantity: number; location: string | null; company: string | null; vendor: string; mine: boolean; claim: string | null }>(
    `SELECT f.*, u.organization AS company, u.name AS vendor, (f.user_id=$1) AS mine,
            (SELECT c.status FROM free_item_claims c WHERE c.item_id=f.id AND c.user_id=$1) AS claim
     FROM free_items f JOIN "user" u ON u.id=f.user_id WHERE f.moderation='ok' ORDER BY f.created_at DESC LIMIT 100`, [userId]);
  if (!rows.length) return <Empty title="No free items right now" hint="Vendors give away samples, trial licences and surplus materials to schools here." />;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((f) => (
        <article key={f.id} className="card flex flex-col p-5">
          <span className="chip w-fit"><Gift size={12} /> {f.category} · {f.quantity} available</span>
          <h3 className="mt-2 font-bold">{f.title}</h3>
          <p className="text-sm text-ink-900/60">{f.company ?? f.vendor}{f.location ? ` · ${f.location}` : ""}</p>
          <p className="mt-3 text-sm text-ink-900/70">{f.description}</p>
          <div className="mt-auto pt-4">
            {f.mine ? <span className="chip">Your item</span> : f.claim ? <span className="chip capitalize bg-emerald-50 text-emerald-700">Request {f.claim}</span> : (
              <details>
                <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Request this</summary>
                <form action={claimFreeItem} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input type="hidden" name="id" value={f.id} />
                  <input name="message" maxLength={500} placeholder="Why your school needs it (optional)" className="input flex-1" />
                  <SubmitButton>Send request</SubmitButton>
                </form>
              </details>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
