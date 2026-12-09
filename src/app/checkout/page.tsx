import type { Metadata } from "next";
import { Suspense } from "react";
import { CommerceShell } from "@/components/checkout/CommerceShell";
import { CheckoutContent } from "@/components/checkout/CheckoutContent";
import { WooCheckout } from "@/components/checkout/WooCheckout";

type CheckoutParams = { canceled?: string; source?: string; expired?: string; paymentError?: string; verificationPending?: string };

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export default function CheckoutPage(props: { searchParams: Promise<CheckoutParams> }) {
  return <CommerceShell title="Checkout"><Suspense fallback={<p>Loading checkout...</p>}><CheckoutWithParams {...props} /></Suspense></CommerceShell>;
}
async function CheckoutWithParams({ searchParams }: { searchParams: Promise<CheckoutParams> }) {
  const { canceled, source, expired, paymentError, verificationPending } = await searchParams;
  if (source === "woocommerce") return <WooCheckout canceled={canceled === "1"} expired={expired === "1"} paymentError={paymentError === "1"} verificationPending={verificationPending === "1"} />;
  return <CheckoutContent canceled={canceled === "1"} />;
}
