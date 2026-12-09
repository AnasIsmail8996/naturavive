import { Suspense } from "react";
import { cookies } from "next/headers";
import { getStripe } from "@/lib/stripe";
import { WOO_COOKIE } from "@/lib/woocommerce";
import { sandboxPaymentsConfigured, sandboxProof } from "@/lib/woocommerce-sandbox";
import { CommerceShell } from "@/components/checkout/CommerceShell";

export const metadata = { title: "Test payment result", robots: { index: false, follow: false } };
export default function TestSuccess(props: { searchParams: Promise<{ session_id?: string }> }) {
  return <CommerceShell title="Test payment result" storeCart><Suspense fallback={<p>Verifying test payment...</p>}><Result {...props} /></Suspense></CommerceShell>;
}
async function Result({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  const token = (await cookies()).get(WOO_COOKIE)?.value;
  let paid = false;
  let total = "";
  if (sandboxPaymentsConfigured() && token && session_id && /^cs_test_[A-Za-z0-9]+$/.test(session_id)) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(session_id);
      paid = !session.livemode && session.payment_status === "paid" && session.metadata?.sandbox === "woo-cart" && session.metadata.cartProof === sandboxProof(token);
      if (paid) total = new Intl.NumberFormat("en-US", { style: "currency", currency: session.currency || "usd" }).format((session.amount_total || 0) / 100);
    } catch { /* Only Stripe's verified result can confirm payment. */ }
  }
  return <section><h2>{paid ? "Test payment successful" : "Test payment not confirmed"}</h2><p>{paid ? `Stripe confirmed a sandbox payment of ${total}. No real money was charged. No WooCommerce order or shipment was created.` : "Return to checkout to try again, or refresh to check the test payment."}</p><a href="/checkout?source=woocommerce">Return to test checkout</a></section>;
}
