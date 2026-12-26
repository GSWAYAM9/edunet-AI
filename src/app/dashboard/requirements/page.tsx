import Link from "next/link";
import { ClipboardCheck, MapPin, Sparkles } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { VENDOR_CATEGORIES } from "@/lib/modules";
import { vendorCategories, vendorsForRequirement } from "@/lib/matching";
import { Empty, Field, FormPanel, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { GLOBAL_COUNTRIES } from "@/lib/global-jobs";
import { WorldwideTenders } from "./WorldwideTenders";
import { closeRequirement, postRequirement, setQuoteStatus, submitQuote } from "../actions";

export const metadata = { title: "School Requirements – Principals Connect AI" };

type Req = { id: number; user_id: string; title: string; category: string; description: string; quantity: string | null; budget: string | null; needed_by: string | null; location: string | null; status: string; moderation: string; mod_reason: string | null; created_at: string };

export default async function RequirementsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const u = await requireUser();
  const isVendor = u.role === "vendor";
  if (isVendor) {
    const tab = t === "quotes" ? "quotes" : t === "worldwide" ? "worldwide" : "open";
    return (
      <>
        <PageHeader icon={ClipboardCheck} accent="bg-emerald-600" title={tab === "quotes" ? "Submit Quotation" : tab === "worldwide" ? "Worldwide School Tenders" : "School Requirements"}
          subtitle={tab === "worldwide"
            ? "Open tenders, RFPs and RFQs from schools, districts, universities and education ministries around the world — with what they need, budgets and bid deadlines."
            : "Vendor Matching AI ranks open school requirements by how well they fit your products. Quote directly; schools are notified instantly."} />
        <Tabs base="/dashboard/requirements" current={tab} tabs={[{ id: "open", label: "✨ Open requirements for you" }, { id: "worldwide", label: "🌍 Worldwide tenders (live)" }, { id: "quotes", label: "My quotations" }]} />
        {tab === "open" && <VendorOpen userId={u.id} profileCategory={u.vendorCategory ?? null} />}
        {tab === "worldwide" && <WorldwideTenders categories={VENDOR_CATEGORIES} countries={GLOBAL_COUNTRIES} defaultCategory={(await vendorCategories(u.id, u.vendorCategory ?? null))[0] ?? u.vendorCategory ?? ""} />}
        {tab === "quotes" && <MyQuotes userId={u.id} />}
      </>
    );
  }
  if (u.role === "teacher") {
    return <Empty title="School requirements are posted by principals and schools" hint="Ask your principal to post purchase needs here so matching vendors can quote." />;
  }
  return (
    <>
      <PageHeader icon={ClipboardCheck} accent="bg-emerald-600" title="School Requirements"
        subtitle="Tell suppliers what your school needs. The Vendor Matching AI notifies the best-fit vendors, and their quotations arrive here." />
      <FormPanel title="＋ Post a requirement" action={postRequirement} submit="Post & notify matching vendors">
        <Field label="What do you need? *" full><input name="title" required maxLength={140} className="input" placeholder="e.g. 40 interactive smart boards for classrooms" /></Field>
        <Field label="Category *"><select name="category" required className="input">{VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Quantity"><input name="quantity" className="input" placeholder="e.g. 40 units / 1,200 students" /></Field>
        <Field label="Budget"><input name="budget" className="input" placeholder="e.g. ₹20 lakh" /></Field>
        <Field label="Needed by"><input name="needed_by" type="date" className="input" /></Field>
        <Field label="Delivery location"><input name="location" defaultValue={[u.city, u.country].filter(Boolean).join(", ")} className="input" /></Field>
        <Field label="Details *" full><textarea name="description" required maxLength={2000} className="input min-h-28" placeholder="Specifications, installation, warranty, timelines…" /></Field>
      </FormPanel>
      <SchoolMine userId={u.id} />
    </>
  );
}

async function SchoolMine({ userId }: { userId: string }) {
  const reqs = await query<Req>(`SELECT * FROM school_requirements WHERE user_id=$1 ORDER BY created_at DESC`, [userId]);
  if (!reqs.length) return <Empty title="No requirements posted yet" hint="Post one above. Matching vendors are notified and reply with quotations." />;
  const quotes = await query<{ id: number; requirement_id: number; price: string; delivery: string | null; message: string | null; status: string; created_at: string; vendor_id: string; name: string; organization: string | null; email: string }>(
    `SELECT q.*, u.name, u.organization, u.email FROM requirement_quotes q JOIN "user" u ON u.id=q.vendor_id
     JOIN school_requirements r ON r.id=q.requirement_id WHERE r.user_id=$1 ORDER BY q.created_at DESC`, [userId]);
  const suggestions = await Promise.all(reqs.map((r) => (r.status === "open" ? vendorsForRequirement(r, 4) : Promise.resolve([]))));
  return (
    <div className="space-y-4">
      {reqs.map((r, i) => {
        const qs = quotes.filter((q) => q.requirement_id === r.id);
        return (
          <div key={r.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold">{r.title}</h3>
                <p className="text-sm text-ink-900/55">{[r.category, r.quantity && `Qty ${r.quantity}`, r.budget && `Budget ${r.budget}`, r.needed_by && `by ${fmtDate(r.needed_by)}`].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex items-center gap-2">
                {r.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
                <span className={`chip ${r.status === "open" ? "bg-emerald-50 text-emerald-700" : ""}`}>{r.status}</span>
                <form action={closeRequirement}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn-ghost btn-sm">{r.status === "open" ? "Close" : "Reopen"}</SubmitButton></form>
              </div>
            </div>
            <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-ink-900/55">Quotations ({qs.length})</h4>
            {qs.length === 0 ? <p className="mt-1 text-sm text-ink-900/55">No quotations yet.</p> : (
              <ul className="mt-2 divide-y divide-ink-900/5">
                {qs.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{q.organization ?? q.name} <span className="font-normal text-ink-900/55">· {q.email}</span></p>
                      <p className="text-sm"><span className="font-semibold text-emerald-700">{q.price}</span>{q.delivery ? ` · Delivery: ${q.delivery}` : ""}</p>
                      {q.message && <p className="text-sm text-ink-900/65">{q.message}</p>}
                    </div>
                    <span className="chip capitalize">{q.status}</span>
                    <Link href={`/dashboard/network?tab=messages&with=${q.vendor_id}`} className="btn-ghost btn-sm">Message</Link>
                    {["shortlisted", "accepted", "declined"].filter((st) => st !== q.status).map((st) => (
                      <form key={st} action={setQuoteStatus}>
                        <input type="hidden" name="id" value={q.id} /><input type="hidden" name="status" value={st} />
                        <SubmitButton className="btn-ghost btn-sm capitalize">{st === "shortlisted" ? "Shortlist" : st === "accepted" ? "Accept" : "Decline"}</SubmitButton>
                      </form>
                    ))}
                  </li>
                ))}
              </ul>
            )}
            {suggestions[i].length > 0 && (
              <div className="mt-4 rounded-xl bg-paper p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-900/55"><Sparkles size={13} /> Suggested suppliers</p>
                <ul className="space-y-1.5">
                  {suggestions[i].map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold">{v.company}</span><span className="text-ink-900/55">· {v.title}</span>
                      <span className="text-xs text-ink-900/45">({v.reasons.join(", ")})</span>
                      {v.user_id && <Link href={`/dashboard/network?tab=messages&with=${v.user_id}`} className="ml-auto text-xs font-semibold text-ink-700 hover:underline">Message</Link>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

async function VendorOpen({ userId, profileCategory }: { userId: string; profileCategory: string | null }) {
  const cats = await vendorCategories(userId, profileCategory);
  const listings = await query<{ t: string }>(`SELECT title || ' ' || description AS t FROM vendor_listings WHERE user_id=$1`, [userId]);
  const myWords = new Set(listings.map((l) => l.t).join(" ").toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const reqs = await query<Req & { school: string | null; quoted: boolean }>(
    `SELECT r.*, u.organization AS school, EXISTS (SELECT 1 FROM requirement_quotes q WHERE q.requirement_id=r.id AND q.vendor_id=$1) AS quoted
     FROM school_requirements r JOIN "user" u ON u.id=r.user_id
     WHERE r.status='open' AND r.moderation='ok' AND r.user_id <> $1 AND (r.needed_by IS NULL OR r.needed_by >= CURRENT_DATE)
     ORDER BY r.created_at DESC LIMIT 300`, [userId]);
  const ranked = reqs.map((r) => {
    const reasons: string[] = [];
    let score = 0;
    if (cats.includes(r.category)) { score += 60; reasons.push(`In your category: ${r.category}`); }
    const overlap = [...new Set(`${r.title} ${r.description}`.toLowerCase().match(/[a-z]{4,}/g) ?? [])].filter((w) => myWords.has(w)).length;
    if (overlap) { score += Math.min(30, overlap * 6); reasons.push("Matches your products"); }
    return { ...r, score, reasons };
  }).sort((a, b) => b.score - a.score || +new Date(b.created_at) - +new Date(a.created_at));

  return (
    <>
      {cats.length === 0 && (
        <p className="mb-5 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900">
          Set your category in <Link href="/dashboard/profile" className="font-semibold underline">Company Profile</Link> or <Link href="/dashboard/vendors?tab=mine" className="font-semibold underline">add a product</Link> so the AI can match requirements to you.
        </p>
      )}
      {ranked.length === 0 ? <Empty title="No open school requirements right now" hint="You'll be notified the moment a school posts one in your category." /> : (
        <div className="space-y-4">
          {ranked.map((r) => (
            <article key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="chip">{r.category}</span>
                  <h3 className="mt-2 font-bold">{r.title}</h3>
                  <p className="text-sm text-ink-900/55">{r.school ?? "A school"}{r.location ? <> · <MapPin size={12} className="inline" /> {r.location}</> : null} · posted {fmtDate(r.created_at)}</p>
                </div>
                {r.score > 0 && <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{Math.min(99, r.score)}% fit</span>}
              </div>
              <p className="mt-3 text-sm text-ink-900/70">{r.description}</p>
              <p className="mt-2 text-xs text-ink-900/50">{[r.quantity && `Qty: ${r.quantity}`, r.budget && `Budget: ${r.budget}`, r.needed_by && `Needed by ${fmtDate(r.needed_by)}`].filter(Boolean).join(" · ")}</p>
              {r.reasons.length > 0 && <p className="mt-2 text-sm"><span className="font-semibold">Why you:</span> {r.reasons.join(" · ")}</p>}
              <details className="mt-3" open={false}>
                <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">{r.quoted ? "Update quotation" : "Submit quotation"}</summary>
                <form action={submitQuote} className="mt-3 grid gap-2 sm:grid-cols-2">
                  <input type="hidden" name="requirement_id" value={r.id} />
                  <input name="price" required maxLength={80} placeholder="Price, e.g. ₹48,000 per unit incl. GST" className="input" />
                  <input name="delivery" maxLength={120} placeholder="Delivery timeline, e.g. 3 weeks" className="input" />
                  <textarea name="message" maxLength={2000} placeholder="What's included: warranty, installation, training…" className="input min-h-20 sm:col-span-2" />
                  <div className="sm:col-span-2"><SubmitButton pendingText="Sending…">Send quotation</SubmitButton></div>
                </form>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

async function MyQuotes({ userId }: { userId: string }) {
  const rows = await query<{ id: number; price: string; delivery: string | null; message: string | null; status: string; created_at: string; title: string; req_status: string; school: string | null; school_id: string }>(
    `SELECT q.*, r.title, r.status AS req_status, u.organization AS school, u.id AS school_id FROM requirement_quotes q
     JOIN school_requirements r ON r.id=q.requirement_id JOIN "user" u ON u.id=r.user_id WHERE q.vendor_id=$1 ORDER BY q.created_at DESC`, [userId]);
  if (!rows.length) return <Empty title="No quotations submitted yet" hint="Open a school requirement and send your price in a minute." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((q) => (
        <div key={q.id} className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{q.title} <span className="font-normal text-ink-900/55">· {q.school ?? "School"}</span></p>
            <p className="text-sm"><span className="font-semibold text-emerald-700">{q.price}</span>{q.delivery ? ` · ${q.delivery}` : ""} · {fmtDate(q.created_at)}</p>
          </div>
          <span className={`chip capitalize ${q.status === "accepted" ? "bg-emerald-50 text-emerald-700" : q.status === "declined" ? "bg-red-50 text-red-700" : ""}`}>{q.status}</span>
          <Link href={`/dashboard/network?tab=messages&with=${q.school_id}`} className="btn-ghost btn-sm">Message school</Link>
        </div>
      ))}
    </div>
  );
}
