import { NextResponse } from "next/server";
import { validOrderInput, verifiedWooSession } from "@/lib/woocommerce";

export async function POST(request: Request) {
  try {
    const { sessionId, order, key } = await request.json();
    if (!validOrderInput(order, key) || typeof sessionId !== "string" || !/^cs_(test_|live_)?[A-Za-z0-9]{5,200}$/.test(sessionId)) throw new Error("Invalid request");
    const session = await verifiedWooSession(sessionId, order, key);
    // Sandbox payments must never mark a production WooCommerce order paid.
    return NextResponse.json({ verified: true, paid: session.livemode && session.payment_status === "paid", amount: session.amount_total, currency: session.currency, transaction: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ verified: false }, { status: 403, headers: { "Cache-Control": "no-store" } }); }
}
