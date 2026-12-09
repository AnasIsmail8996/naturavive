import type { Metadata } from "next";
import { Suspense } from "react";
import { CommerceShell } from "@/components/checkout/CommerceShell";
import { CheckoutContent } from "@/components/checkout/CheckoutContent";
import { WooCheckout } from "@/components/checkout/WooCheckout";

type CheckoutParams = { canceled?: string; source?: string; expired?: string; paymentError?: string; verificationPending?: string };

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export default function CheckoutPage(props: { searchParams: Promise<CheckoutParams> }) {
  return <Suspense fallback={<CommerceShell title="Checkout"><p>Loading checkout...</p></CommerceShell>}><CheckoutWithParams {...props} /></Suspense>;
}
async function CheckoutWithParams({ searchParams }: { searchParams: Promise<CheckoutParams> }) {
  const { canceled, source, expired, paymentError, verificationPending } = await searchParams;
  if (source === "woocommerce") return <CommerceShell title="Checkout" storeCart><WooCheckout canceled={canceled === "1"} expired={expired === "1"} paymentError={paymentError === "1"} verificationPending={verificationPending === "1"} /></CommerceShell>;
  return <CommerceShell title="Checkout"><CheckoutContent canceled={canceled === "1"} /></CommerceShell>;
}
