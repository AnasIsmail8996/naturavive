import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CommerceShell } from "@/components/checkout/CommerceShell";
import { getStripe } from "@/lib/stripe";
import { formatMoney } from "@/config/checkout";
import styles from "@/components/checkout/checkout.module.css";
import { ConfirmedPurchase } from "@/components/checkout/ConfirmedPurchase";
import type { CartItem } from "@/components/checkout/CartProvider";

export const metadata: Metadata = { title: "Payment status", robots: { index: false, follow: false } };
export default function SuccessPage(props: { searchParams: Promise<{ session_id?: string }> }) {
  return <CommerceShell title="Payment status"><Suspense fallback={<p>Checking payment status...</p>}><PaymentStatus {...props} /></Suspense></CommerceShell>;
}
async function PaymentStatus({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  let paid = false;
  let total = "";
  let purchased: CartItem[] = [];
  if (session_id && /^cs_(test_|live_)?[a-zA-Z0-9]+$/.test(session_id)) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(session_id);
      paid = session.payment_status === "paid" && session.metadata?.store === "coastalvitalitys.com";
      if (paid && session.amount_total !== null) total = formatMoney(session.amount_total);
      if (paid) purchased = JSON.parse(session.metadata?.items || "[]");
    } catch { /* Never infer payment success from a URL alone. */ }
  }
  return <div className={styles.empty}>
    {paid && session_id && <ConfirmedPurchase sessionId={session_id} purchased={purchased} />}
    <h2>{paid ? "Thank you for your order." : "We could not confirm your payment yet."}</h2>
    <p>{paid ? `Your payment of ${total} has been confirmed. Thank you for shopping with Coastal Vitality.` : "If you have already paid, please check your receipt before trying again. You can refresh this page to check the payment status."}</p>
    <Link className={styles.primary} href={paid ? "/#products" : "/cart"}>{paid ? "Continue shopping" : "Return to cart"}</Link>
  </div>;
}
