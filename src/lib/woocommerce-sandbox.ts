import { createHash } from "node:crypto";
import { getStripe } from "./stripe";
import { WooError, wooRequest } from "./woocommerce";

// Local simulation only: never creates a Woo order, reduces stock or runs fulfillment.
export function sandboxPaymentsConfigured() {
  return process.env.NODE_ENV === "development" && /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || "");
}
export function sandboxProof(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export async function createWooSandboxSession(token: string, origin: string) {
  if (!sandboxPaymentsConfigured()) throw new WooError("Local test payments are not enabled.", 403);
  const cart = await wooRequest("wc/store/v1/cart", undefined, token);
  const total = Number(cart.totals?.total_price);
  if (!cart.items?.length || !Number.isSafeInteger(total) || total < 50 || cart.totals.currency_code !== "USD" || cart.totals.currency_minor_unit !== 2) throw new WooError("Review a valid USD cart before testing.", 400);
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    customer_email: cart.billing_address.email || undefined,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: total, product_data: {
      name: "TEST ONLY - Coastal Vitality cart",
      description: cart.items.map((item: { name: string; quantity: number }) => `${item.quantity} x ${item.name}`).join(", ").slice(0, 500),
    } } }],
    metadata: { sandbox: "woo-cart", cartProof: sandboxProof(token) },
    success_url: `${origin}/checkout/test-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/checkout?source=woocommerce&canceled=1`,
  });
  if (session.livemode || !session.url) throw new WooError("A sandbox session could not be created.", 503);
  return session.url;
}
