import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Header, Page } from "@/components/chrome";
import { Tick } from "@/components/icons";
import { OrderCard } from "@/components/order-view";
import { Restocking } from "@/components/restocking";
import { c } from "@/lib/c";
import { loadOwnOrder } from "@/lib/server/own-order";
import { paymentProvider } from "@/lib/server/pay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await loadOwnOrder(id);
  if (r.kind === "none") redirect("/account");
  if (r.kind === "down") return <Restocking />;
  const { order } = r;
  const paid = order.paymentStatus === "PAID";
  const canPay = !paid && !order.cancelled && paymentProvider().id !== "none";
  return (
    <Page header={<Header />} tab="none" footer={false} bagBar={false}>
      <div className="bx-wrap" style={{ maxWidth: 720, paddingTop: 28, paddingBottom: 56, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
          <span className="bx-pop bx-leafpat" style={{ width: 88, height: 88, borderRadius: 999, backgroundColor: paid ? c.leaf : c.sand2, display: "grid", placeItems: "center" }}><Tick size={44} /></span>
          <h1 className="bx-display" style={{ margin: 0, fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{order.cancelled ? "Order cancelled" : paid ? "Thank you, order placed" : "Order received"}</h1>
          <p style={{ margin: 0, fontSize: 15, color: c.grey6, maxWidth: 460 }}>
            {order.cancelled ? "This order won't be packed." : paid ? "We'll pack it fresh and send it out." : canPay ? "Your order is saved. Pay now and we'll start packing." : "We'll confirm payment with you before packing."}
          </p>
        </div>
        <OrderCard order={order} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          {canPay && <Link href={`/pay/${id}`} style={{ height: 52, padding: "0 24px", borderRadius: 999, background: c.sand, color: c.ink, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Pay now</Link>}
          <Link href="/account" style={{ height: 52, padding: "0 24px", borderRadius: 999, border: `1.5px solid ${c.leaf7}`, background: c.white, color: c.leaf7, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Track my order</Link>
          <Link href="/shop" style={{ height: 52, padding: "0 12px", fontWeight: 700, display: "inline-flex", alignItems: "center" }}>Keep shopping</Link>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: c.grey6, textAlign: "center" }}>Keep your order number. With your mobile number it shows your order on any device.</p>
      </div>
    </Page>
  );
}
