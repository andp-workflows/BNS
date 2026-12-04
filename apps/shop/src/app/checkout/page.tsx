import type { Metadata } from "next";

import { CheckoutView } from "@/components/checkout-view";
import { paymentProvider } from "@/lib/server/pay";
import { site } from "../../../content/shop.config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  const provider = paymentProvider();
  return <CheckoutView provider={provider.id} gateway={provider.id === "demo" ? provider.label : site.gateway} />;
}
