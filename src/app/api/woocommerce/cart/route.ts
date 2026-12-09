import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createWooSandboxSession, sandboxPaymentsConfigured } from "@/lib/woocommerce-sandbox";
import { livePaymentsConfigured, sameOrigin, WOO_COOKIE, WooError, wooRequest, wooAddress } from "@/lib/woocommerce";

const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
  try {
    const token = (await cookies()).get(WOO_COOKIE)?.value;
    if (!token) return reply({ error: "Your checkout link has expired. Return to your .us cart and continue to checkout again." }, 401);
    const [cart, config] = await Promise.all([wooRequest("wc/store/v1/cart", undefined, token), wooRequest("coastal-bridge/v1/config")]);
    return reply({ cart, config: { ...config, livePayments: livePaymentsConfigured(), testPayments: sandboxPaymentsConfigured() } });
  } catch (error) { return reply({ error: error instanceof Error ? error.message : "Unable to load cart." }, error instanceof WooError ? error.status : 503); }
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Invalid request origin." }, 403);
  try {
    const token = (await cookies()).get(WOO_COOKIE)?.value;
    if (!token) return reply({ error: "Your cart session expired. Please return to the store." }, 401);
    const raw = await request.text();
    if (raw.length > 16000) return reply({ error: "Request too large." }, 400);
    const { action, data } = JSON.parse(raw);
    if (action === "sandbox") return reply({ testUrl: await createWooSandboxSession(token, new URL(request.url).origin) });
    const routes: Record<string, string> = { address: "cart/update-customer", coupon: "cart/apply-coupon", removeCoupon: "cart/remove-coupon", shipping: "cart/select-shipping-rate", checkout: "checkout" };
    if (!Object.hasOwn(routes, action) || !data || typeof data !== "object" || Array.isArray(data)) return reply({ error: "Invalid cart action." }, 400);
    if (action === "checkout" && !livePaymentsConfigured()) return reply({ error: "Card payment is not available yet. Please use the store checkout." }, 503);
    if (action === "address" || action === "checkout") {
      data.billing_address = wooAddress(data.billing_address, true);
      data.shipping_address = wooAddress(data.shipping_address);
    }
    const body = action === "checkout" ? { billing_address: data.billing_address, shipping_address: data.shipping_address, additional_fields: data.additional_fields, customer_note: data.customer_note, payment_method: "coastal_com", payment_data: [] } : data;
    return reply(await wooRequest(`wc/store/v1/${routes[action]}`, body, token));
  } catch (error) { return reply({ error: error instanceof SyntaxError ? "Invalid request." : error instanceof Error ? error.message : "Unable to update checkout." }, error instanceof SyntaxError ? 400 : error instanceof WooError ? error.status : 503); }
}
