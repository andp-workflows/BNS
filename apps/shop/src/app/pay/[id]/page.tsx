import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DemoPay } from "@/components/demo-pay";
import { Restocking } from "@/components/restocking";
import { loadOwnOrder } from "@/lib/server/own-order";
import { paymentProvider } from "@/lib/server/pay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo payment", robots: { index: false } };

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await loadOwnOrder(id);
  if (r.kind === "none") redirect("/account");
  if (r.kind === "down") return <Restocking />;
  if (paymentProvider().id !== "demo" || r.order.paymentStatus === "PAID" || r.order.cancelled) redirect(`/order/${id}`);
  return <DemoPay id={id} number={r.order.number} total={r.order.total} method={r.method} />;
}
