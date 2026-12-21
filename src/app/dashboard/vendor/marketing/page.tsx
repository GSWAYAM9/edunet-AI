import Link from "next/link";
import { Megaphone, Send, Sparkles } from "lucide-react";
import { query } from "@/lib/db";
import { marketingTargets, vendorCategories } from "@/lib/matching";
import { Empty, PageHeader, Stat, fmtDateTime } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { promoteOffer } from "../../actions";
import { requireVendor } from "../guard";
import { PitchWriter } from "./PitchWriter";

export const metadata = { title: "Reach Schools – Principals Connect AI" };

export default async function MarketingPage() {
  const u = await requireVendor();
  const cats = await vendorCategories(u.id, u.vendorCategory);
  const [targets, offers, history, leads] = await Promise.all([
    marketingTargets(u.id, cats, 50),
    query<{ id: number; title: string }>(`SELECT id, title FROM vendor_offers WHERE user_id=$1 AND moderation='ok' AND (valid_until IS NULL OR valid_until >= CURRENT_DATE) ORDER BY created_at DESC`, [u.id]),
    query<{ id: number; reached: number; created_at: string; title: string | null }>(
      `SELECT p.id, p.reached, p.created_at, o.title FROM vendor_promotions p LEFT JOIN vendor_offers o ON o.id=p.offer_id WHERE p.user_id=$1 ORDER BY p.created_at DESC LIMIT 10`, [u.id]),
    query<{ n: number }>(`SELECT (SELECT count(*) FROM enquiries e JOIN vendor_listings v ON v.id=e.item_id WHERE e.item_type='quote' AND v.user_id=$1)
       + (SELECT count(*) FROM free_item_claims c JOIN free_items i ON i.id=c.item_id WHERE i.user_id=$1) AS n`, [u.id]),
  ]);
  const withDemand = targets.filter((t) => t.open_reqs > 0).length;

  return (
    <>
      <PageHeader icon={Megaphone} accent="bg-fuchsia-600" title="Reach Schools"
        subtitle="Marketing AI finds the schools most likely to buy from you, sends your offers to them, and writes outreach that principals actually read." />
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Schools matched to you" value={targets.length} hint={cats.length ? cats.join(", ") : "Set your category"} />
        <Stat label="With open requirements" value={withDemand} hint="Ready to buy now" />
        <Stat label="Leads received" value={Number(leads[0]?.n ?? 0)} hint="Quote requests + free-item requests" />
      </div>

      <h2 className="mb-3 flex items-center gap-2 font-bold"><Send size={17} /> Send an offer to matching schools</h2>
      {offers.length === 0 ? (
        <p className="card mb-8 px-5 py-4 text-sm text-ink-900/65">Create an offer first in <Link href="/dashboard/vendor/offers" className="font-semibold underline">Offers</Link>.</p>
      ) : (
        <form action={promoteOffer} className="card mb-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
          <select name="offer_id" className="input flex-1">{offers.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select>
          <SubmitButton pendingText="Sending…" className="btn-primary">Notify {targets.length} school{targets.length === 1 ? "" : "s"}</SubmitButton>
          <p className="text-xs text-ink-900/50 sm:max-w-52">Once every 24 hours, to keep schools&apos; inboxes useful.</p>
        </form>
      )}

      <h2 className="mb-3 flex items-center gap-2 font-bold"><Sparkles size={17} /> AI pitch writer</h2>
      <div className="mb-8"><PitchWriter offers={offers} /></div>

      <h2 className="mb-3 font-bold">Schools to reach</h2>
      {targets.length === 0 ? <Empty title="No matching schools yet" hint="As schools join and post requirements in your category, they'll be ranked here." /> : (
        <div className="card divide-y divide-ink-900/5">
          {targets.slice(0, 25).map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.organization ?? t.name} <span className="font-normal text-ink-900/55">· {[t.city, t.country, t.board].filter(Boolean).join(", ")}</span></p>
                <p className="text-xs text-ink-900/55">{t.reasons.join(" · ")}</p>
              </div>
              {t.open_reqs > 0 && <Link href="/dashboard/requirements" className="btn-primary btn-sm">Quote now</Link>}
              <Link href={`/dashboard/network?tab=messages&with=${t.id}`} className="btn-ghost btn-sm">Message</Link>
            </div>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 font-bold">Campaign history</h2>
          <div className="card divide-y divide-ink-900/5">
            {history.map((h) => (
              <p key={h.id} className="px-5 py-3 text-sm">{h.title ?? "Deleted offer"} <span className="text-ink-900/55">· sent to {h.reached} schools · {fmtDateTime(h.created_at)}</span></p>
            ))}
          </div>
        </>
      )}
    </>
  );
}
