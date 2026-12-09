import { NextResponse } from "next/server";
import { getCheckoutProduct } from "@/data/products";
import { getSiteUrl, getStripe } from "@/lib/stripe";
import { validateCheckout } from "@/lib/checkout-validation";
import { checkoutConfig } from "@/config/checkout";

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }
  const body = validateCheckout(raw);
  if (!body) return NextResponse.json({ error: "Please check your cart, email and shipping address." }, { status: 400 });
  try {
    const stripe = getStripe();
    const couponCode = (raw as Record<string, unknown>).couponCode;
    if (couponCode !== undefined && (typeof couponCode !== "string" || couponCode.length > 100)) return NextResponse.json({ error: "Invalid coupon code." }, { status: 400 });
    const promotion = typeof couponCode === "string" && couponCode.trim() ? (await stripe.promotionCodes.list({ code: couponCode.trim(), active: true, limit: 1 })).data[0] : undefined;
    if (couponCode && !promotion) return NextResponse.json({ error: "Coupon not found or expired. Update the code in your order summary." }, { status: 400 });
    // Keep local testing on localhost while production uses its configured domain.
    const siteUrl = process.env.NODE_ENV === "development" ? new URL(request.url).origin : getSiteUrl();
    const { shipping } = body;
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      submit_type: "pay",
      billing_address_collection: "required",
      customer_email: body.email,
      ...(promotion ? { discounts: [{ promotion_code: promotion.id }] } : { allow_promotion_codes: true }),
      line_items: body.items.map(({ productId, quantity }) => {
        const product = getCheckoutProduct(productId)!;
        return { quantity, price_data: { currency: "usd", unit_amount: product.priceCents, product_data: { name: product.name, description: product.benefit } } };
      }),
      shipping_options: [{ shipping_rate_data: { display_name: "Flat rate", type: "fixed_amount", fixed_amount: { amount: checkoutConfig.shippingCents, currency: "usd" } } }],
      payment_intent_data: {
        shipping: { name: `${shipping.firstName} ${shipping.lastName}`, phone: shipping.phone || undefined, address: { line1: shipping.address, line2: shipping.apartment || undefined, city: shipping.city, state: shipping.state, postal_code: shipping.postalCode, country: shipping.country } },
        metadata: { store: "coastalvitalitys.com", orderNote: body.note },
      },
      success_url: `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/checkout?canceled=1`,
      metadata: { store: "coastalvitalitys.com", items: JSON.stringify(body.items), orderNote: body.note },
    });
    if (!session.url) throw new Error("Missing checkout URL");
    return NextResponse.json({ url: session.url });
  } catch {
    console.error("[checkout] Unable to create Stripe session");
    return NextResponse.json({ error: "Payment is temporarily unavailable. Your cart is saved. Please try again." }, { status: 503 });
  }
}
