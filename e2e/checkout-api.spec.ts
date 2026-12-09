import { test, expect } from "@playwright/test";
import { POST } from "../src/app/api/checkout/route";
import { validateCheckout } from "../src/lib/checkout-validation";
import { getStripe } from "../src/lib/stripe";
import { checkoutConfig } from "../src/config/checkout";

const valid = {
  items: [{ productId: "daily-essentials", quantity: 2 }, { productId: "gut-balance", quantity: 1 }],
  email: "checkout-test@example.com",
  shipping: { firstName: "Checkout", lastName: "Test", address: "123 Test Street", apartment: "", city: "New York", state: "NY", postalCode: "10001", country: "US", phone: "" },
  note: "Test fixture, no external request.",
};

test("validates required delivery and contact information", () => {
  expect(validateCheckout(valid)).toEqual(valid);
  for (const email of [null, "not-an-email", "a@", ""]) expect(validateCheckout({ ...valid, email })).toBeNull();
  for (const shipping of [{}, { ...valid.shipping, address: "   " }, { ...valid.shipping, state: "XX" }, { ...valid.shipping, postalCode: "abc" }, { ...valid.shipping, country: "GB" }]) expect(validateCheckout({ ...valid, shipping })).toBeNull();
});

test("rejects unknown products, duplicate lines and invalid quantities", () => {
  for (const productId of ["missing", "__proto__", "constructor"]) expect(validateCheckout({ ...valid, items: [{ productId, quantity: 1 }] })).toBeNull();
  for (const quantity of [0, -1, 1.5, "2", 100, null]) expect(validateCheckout({ ...valid, items: [{ productId: "daily-essentials", quantity }] })).toBeNull();
  expect(validateCheckout({ ...valid, items: [] })).toBeNull();
  expect(validateCheckout({ ...valid, items: [valid.items[0], valid.items[0]] })).toBeNull();
  expect(validateCheckout({ ...valid, note: "x".repeat(501) })).toBeNull();
});

test("malformed and invalid requests return 400 before contacting Stripe", async () => {
  for (const body of ["{", "null", JSON.stringify({ productId: "daily-essentials" }), JSON.stringify({ ...valid, email: "" })]) {
    const response = await POST(new Request("http://localhost/api/checkout", { method: "POST", body }));
    expect(response.status).toBe(400);
  }
});

test("Stripe handoff uses server prices and carries delivery data with verified return URLs", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_local_mock_only";
  process.env.NEXT_PUBLIC_SITE_URL = "https://coastalvitalitys.com";
  const stripe = getStripe();
  const original = stripe.checkout.sessions.create;
  let captured: unknown;
  stripe.checkout.sessions.create = (async (params: unknown) => {
    captured = params;
    return { url: "https://checkout.stripe.com/test-only" };
  }) as typeof original;
  try {
    const response = await POST(new Request("http://localhost/api/checkout", { method: "POST", body: JSON.stringify({ ...valid, priceCents: 1, shippingCents: 0 }) }));
    expect(response.status).toBe(200);
    expect(captured).toMatchObject({
      customer_email: valid.email,
      allow_promotion_codes: true,
      line_items: [{ quantity: 2, price_data: { unit_amount: 3499 } }, { quantity: 1, price_data: { unit_amount: 3299 } }],
      shipping_options: [{ shipping_rate_data: { fixed_amount: { amount: checkoutConfig.shippingCents } } }],
      payment_intent_data: { shipping: { name: "Checkout Test", address: { line1: valid.shipping.address, postal_code: "10001" } } },
      success_url: "https://coastalvitalitys.com/checkout/success?session_id={CHECKOUT_SESSION_ID}",
      cancel_url: "https://coastalvitalitys.com/checkout?canceled=1",
    });
  } finally { stripe.checkout.sessions.create = original; }
});

test("Stripe failures return a recoverable message without leaking provider details", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_local_mock_only";
  const stripe = getStripe();
  const original = stripe.checkout.sessions.create;
  stripe.checkout.sessions.create = (async () => { throw new Error("private provider detail"); }) as typeof original;
  try {
    const response = await POST(new Request("http://localhost/api/checkout", { method: "POST", body: JSON.stringify(valid) }));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private provider detail");
  } finally { stripe.checkout.sessions.create = original; }
});
