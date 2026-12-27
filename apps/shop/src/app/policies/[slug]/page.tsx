import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SimpleText } from "@bhini/ui/simple-text";

import { policies } from "../../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { OpenReviewsButton, RatingLine, ReviewCard } from "@/components/site";
import { c } from "@/lib/c";
import { dmy } from "@/lib/format";
import { getReviews, getSiteContent } from "@/lib/server/site";
import type { PolicySlug, SiteContent } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

const POLICY: PolicySlug[] = ["shipping", "refund", "privacy", "terms"];
const isPolicy = (s: string): s is PolicySlug => (POLICY as string[]).includes(s);
const titleOf = (slug: string, s: SiteContent) => (isPolicy(slug) ? s.policies[slug].title : policies[slug]?.title);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = titleOf((await params).slug, await getSiteContent()) ?? "Policy";
  return { title: t, description: `${t} of Bhini Naturals.` };
}

const box = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: "8px 20px" } as const;
const linkStyle = { color: c.leaf7, fontWeight: 600 };

/** Policies, FAQs (accordion) and reviews (TASK-19 B4). Text from OPS (TASK-23), config when OPS is down. */
export default async function PolicyPage({ params }: Props) {
  const slug = (await params).slug;
  const s = await getSiteContent();
  const title = titleOf(slug, s);
  if (!title) notFound();
  const reviews = slug === "testimonials" ? await getReviews(1) : null;
  return (
    <Page header={<Header />} tab="none">
      <article className="bx-wrap" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 64 }}>
        <h1 className="bx-display bx-h2" style={{ margin: "0 0 16px", fontWeight: 800, letterSpacing: "-0.03em" }}>{title}</h1>
        {slug === "faqs" && (
          <div data-testid="faqs" style={{ ...box, padding: "4px 20px" }}>
            {s.faqs.length ? s.faqs.map((f, i) => (
              <details key={`${i}-${f.q}`} style={{ borderTop: i ? `1px solid ${c.line}` : "none" }}>
                <summary style={{ fontWeight: 700, fontSize: 16, cursor: "pointer" }}>{f.q}</summary>
                <SimpleText text={f.a} paragraphStyle={{ margin: "0 0 14px", fontSize: 15, lineHeight: 1.65 }} linkStyle={linkStyle} />
              </details>
            )) : <p style={{ fontSize: 15 }}>No questions yet.</p>}
          </div>
        )}
        {slug === "testimonials" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {reviews && reviews.count > 0 ? (
              <>
                <RatingLine average={reviews.average} count={reviews.count} />
                <div data-testid="testimonials" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 12 }}>
                  {reviews.items.map((r) => <ReviewCard key={r.id} r={r} />)}
                </div>
                {reviews.count > reviews.items.length && <OpenReviewsButton testId="all-reviews">See all {reviews.count} reviews</OpenReviewsButton>}
              </>
            ) : (
              <p data-testid="testimonials" style={{ margin: 0, fontSize: 15 }}>{reviews ? "No reviews yet." : "Reviews are not available right now. Please try again in a minute."}</p>
            )}
            {s.social.googleReviews && <p style={{ margin: 0 }}><a href={s.social.googleReviews} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>Write a review on Google ↗</a></p>}
          </div>
        )}
        {isPolicy(slug) && (
          <>
            {s.policies[slug].updatedOn && <p data-testid="updated-on" style={{ margin: "-8px 0 14px", fontSize: 14, color: c.grey7 }}>Last updated {dmy(s.policies[slug].updatedOn!)}</p>}
            <div style={box} data-testid="policy-body">
              <SimpleText text={s.policies[slug].body} paragraphStyle={{ fontSize: 15, lineHeight: 1.65, margin: "12px 0" }} linkStyle={linkStyle} />
            </div>
          </>
        )}
      </article>
    </Page>
  );
}
