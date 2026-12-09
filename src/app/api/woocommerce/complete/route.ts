import { NextResponse } from "next/server";
import { CHECKOUT_ORIGIN, WOO_ORIGIN, validOrderInput, verifiedWooSession, wooRequest } from "@/lib/woocommerce";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const order = Number(params.get("order")), key = params.get("key") || "", sessionId = params.get("session_id") || "";
  try {
    if (!validOrderInput(order, key) || !/^cs_(test_|live_)?[A-Za-z0-9]{5,200}$/.test(sessionId)) throw new Error("Invalid payment");
    const session = await verifiedWooSession(sessionId, order, key);
    if (!session.livemode || session.payment_status !== "paid") throw new Error("Payment not completed");
    await wooRequest(`coastal-bridge/v1/order/${order}/session`, { key, sessionId });
    const response = NextResponse.redirect(`${WOO_ORIGIN}/checkout/order-received/${order}/?key=${encodeURIComponent(key)}`, 303);
    response.headers.set("Cache-Control", "no-store"); response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch { return NextResponse.redirect(`${CHECKOUT_ORIGIN}/checkout?source=woocommerce&verificationPending=1`, 303); }
}
