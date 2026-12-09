import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getStripe } from "@/lib/stripe";
import { CHECKOUT_ORIGIN, orderProof, validOrderInput, verifiedWooSession, wooRequest } from "@/lib/woocommerce";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const order = Number(params.get("order")), key = params.get("key") || "";
    if (!validOrderInput(order, key)) throw new Error("Invalid order");
    const quote = await wooRequest(`coastal-bridge/v1/order/${order}`, { key });
    if (!quote.needsPayment || !Number.isSafeInteger(quote.total) || quote.total <= 0 || quote.currency !== "usd") throw new Error("Order unavailable");
    const stripe = getStripe();
    // Do not send real shoppers into a Stripe sandbox.
    if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") && !process.env.STRIPE_SECRET_KEY?.startsWith("rk_live_")) throw new Error("Live payments are not configured");
    let session = quote.sessionId ? await verifiedWooSession(quote.sessionId, order, key) : null;
    if (session && (session.amount_total !== quote.total || session.currency !== quote.currency)) {
      if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
      session = null;
    }
    if (!session || session.status === "expired") {
      const metadata = { source: "coastalvitality.us", store: "coastalvitalitys.com", wooOrder: String(order), wooProof: orderProof(order, key) };
      const fingerprint = createHash("sha256").update(JSON.stringify([order, key, quote.total, quote.currency, quote.sessionId || "initial"])).digest("hex");
      session = await stripe.checkout.sessions.create({
        mode: "payment", customer_email: quote.billing.email,
        line_items: [{ quantity: 1, price_data: { currency: quote.currency, unit_amount: quote.total, product_data: { name: `Coastal Vitality order #${order}`, description: quote.lines.map((line: { name: string; quantity: number }) => `${line.quantity} × ${line.name}`).join("; ").slice(0, 500) } } }],
        metadata, payment_intent_data: { metadata },
        success_url: `${CHECKOUT_ORIGIN}/api/woocommerce/complete?session_id={CHECKOUT_SESSION_ID}&order=${order}&key=${encodeURIComponent(key)}`,
        cancel_url: `${CHECKOUT_ORIGIN}/checkout?source=woocommerce&canceled=1`,
      }, { idempotencyKey: `woo-${fingerprint}` });
    }
    await wooRequest(`coastal-bridge/v1/order/${order}/session`, { key, sessionId: session.id });
    if (!session.url || session.status !== "open") throw new Error("Payment session is not open");
    const response = NextResponse.redirect(session.url, 303);
    response.headers.set("Cache-Control", "no-store"); response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.redirect(`${CHECKOUT_ORIGIN}/checkout?source=woocommerce&paymentError=1`, 303);
  }
}
