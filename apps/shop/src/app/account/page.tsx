import type { Metadata } from "next";
import Link from "next/link";

import { Header, Page } from "@/components/chrome";
import { TrackForm } from "@/components/track-form";
import { c } from "@/lib/c";
import { orderNumber } from "@/lib/rules";
import { readOwnOrders } from "@/lib/server/app";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Track my order", robots: { index: false } };

export default async function AccountPage() {
  const own = await readOwnOrders();
  return (
    <Page header={<Header />} tab="none">
      <div className="bx-wrap" style={{ maxWidth: 720, paddingTop: 28, paddingBottom: 56, display: "flex", flexDirection: "column", gap: 18 }}>
        <h1 className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>Track my order</h1>
        <p style={{ margin: 0, fontSize: 15, color: c.grey6 }}>No account needed. Enter the mobile number and the order number you got at checkout.</p>
        <TrackForm />
        {own.length > 0 && (
          <section aria-labelledby="own" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 id="own" className="bx-display" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Placed on this device</h2>
            {own.map((o) => (
              <Link key={o.id} href={`/order/${o.id}`} style={{ background: c.white, border: `1px solid ${c.line}`, borderRadius: 16, padding: "0 16px", minHeight: 56, display: "flex", alignItems: "center", justifyContent: "space-between", textDecoration: "none", color: c.ink, fontWeight: 700 }}><span>Order {orderNumber(o.id)}</span><span aria-hidden="true">→</span></Link>
            ))}
          </section>
        )}
      </div>
    </Page>
  );
}
