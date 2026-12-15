import { test, expect } from "@playwright/test";
import { orderProof, sameOrigin, validOrderInput, wooRequest, wooAddress } from "../src/lib/woocommerce";
import { wooCheckoutLabel } from "../src/lib/woo-checkout-label";

test("checkout labels preserve compound names, strength, and distinguishing qualifiers", () => {
  expect(wooCheckoutLabel("Parrox Bacteriostatic Water | 30mL Research")).toBe("Bacteriostatic Water, 30 mL");
  expect(wooCheckoutLabel("Parrox Bacteriostatic Water (30 mL)")).toBe("Bacteriostatic Water, 30 mL");
  expect(wooCheckoutLabel("CJC-1295 & IPAMORELIN 10mg")).toBe("CJC-1295 & Ipamorelin 10 mg");
  expect(wooCheckoutLabel("NAD+ (Buffered)")).toBe("NAD+ (Buffered)");
  expect(wooCheckoutLabel("GHK-Cu 100mg")).toBe("GHK-Cu 100 mg");
});

test("address payload includes optional empty fields required by Woo schema", () => {
  const input = { first_name: " Test ", email: "test@example.com", country: "US" };
  expect(wooAddress(input)).toMatchObject({ first_name: "Test", company: "", address_2: "", phone: "" });
  expect(wooAddress(input)).not.toHaveProperty("email");
  expect(wooAddress(input, true)).toHaveProperty("email", "test@example.com");
});
import { GET as importCart } from "../src/app/api/woocommerce/import/route";
import { POST as paymentStatus } from "../src/app/api/woocommerce/payment-status/route";
import { getStripe } from "../src/lib/stripe";

test("rejects forged order identifiers and cross-site mutation origins", () => {
  expect(validOrderInput(12, "wc_order_abcdef12345")).toBe(true);
  for (const order of [-1, 0, 1.2, "12", null]) expect(validOrderInput(order, "wc_order_abcdef12345")).toBe(false);
  expect(validOrderInput(12, "wrong")).toBe(false);
  expect(sameOrigin(new Request("https://coastalvitalitys.com/api/woocommerce/cart", { headers: { origin: "https://attacker.example" } }))).toBe(false);
  expect(sameOrigin(new Request("https://coastalvitalitys.com/api/woocommerce/cart", { headers: { origin: "https://coastalvitalitys.com" } }))).toBe(true);
});

test("invalid and expired handoffs cannot retain an old cart cookie", async () => {
  const invalid = await importCart(new Request("https://coastalvitalitys.com/api/woocommerce/import?code=bad"));
  expect(invalid.headers.get("location")).toContain("expired=1");
  expect(invalid.headers.get("set-cookie")).toContain("coastal_woo_cart=;");
  expect(invalid.headers.get("cache-control")).toBe("no-store");
});

test("cart handoff exchanges only a fixed server origin and keeps tokens HttpOnly", async () => {
  const original = global.fetch;
  const captured: { url?: string; options?: RequestInit } = {};
  global.fetch = (async (url, options) => { captured.url = String(url); captured.options = options; return Response.json({ cartToken: "header.payload.signature" }); }) as typeof fetch;
  try {
    const response = await importCart(new Request(`https://coastalvitalitys.com/api/woocommerce/import?code=${"a".repeat(64)}&redirect=https://attacker.example`));
    expect(captured.url).toBe("https://coastalvitality.us/wp-json/coastal-bridge/v1/exchange");
    expect(captured.options).toMatchObject({ cache: "no-store", redirect: "error", method: "POST" });
    expect(response.headers.get("location")).toBe("https://coastalvitalitys.com/checkout?source=woocommerce");
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(response.headers.get("set-cookie")).toMatch(/SameSite=lax/i);
    expect(response.headers.get("location")).not.toContain("signature");
  } finally { global.fetch = original; }
});

test("WooCommerce failures are returned without rendering upstream HTML", async () => {
  const original = global.fetch;
  global.fetch = (async () => Response.json({ message: "<strong>Item unavailable</strong>" }, { status: 409 })) as typeof fetch;
  try { await expect(wooRequest("wc/store/v1/cart")).rejects.toThrow("Item unavailable"); }
  finally { global.fetch = original; }
});

test("payment reconciliation requires matching order proof and a live paid session", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_mock_only";
  const stripe = getStripe(), original = stripe.checkout.sessions.retrieve;
  const order = 12, key = "wc_order_abcdef12345";
  let result = { metadata: { source: "coastalvitality.us", wooOrder: "12", wooProof: orderProof(order, key) }, livemode: false, payment_status: "paid", amount_total: 4500, currency: "usd", payment_intent: "pi_fixture" };
  stripe.checkout.sessions.retrieve = (async () => result) as unknown as typeof original;
  const request = (requestKey = key) => new Request("https://coastalvitalitys.com/api/woocommerce/payment-status", { method: "POST", body: JSON.stringify({ sessionId: "cs_test_fixture123", order, key: requestKey }) });
  try {
    const sandbox = await paymentStatus(request());
    expect(await sandbox.json()).toMatchObject({ verified: true, paid: false });
    expect((await paymentStatus(request("wc_order_wrongvalue"))).status).toBe(403);
    result = { ...result, livemode: true };
    expect(await (await paymentStatus(request())).json()).toMatchObject({ verified: true, paid: true, amount: 4500 });
    result = { ...result, payment_status: "unpaid" };
    expect(await (await paymentStatus(request())).json()).toMatchObject({ verified: true, paid: false });
  } finally { stripe.checkout.sessions.retrieve = original; }
});

import { sandboxPaymentsConfigured, createWooSandboxSession } from "../src/lib/woocommerce-sandbox";
test("sandbox cannot run in production or with a live key", async () => {
  const env = process.env as Record<string, string | undefined>;
  const mode=env.NODE_ENV, key=env.STRIPE_SECRET_KEY;
  try {
    env.NODE_ENV="production"; env.STRIPE_SECRET_KEY="sk_test_fixture";
    expect(sandboxPaymentsConfigured()).toBe(false);
    await expect(createWooSandboxSession("test", "http://localhost:3000")).rejects.toThrow("not enabled");
    env.NODE_ENV="development"; env.STRIPE_SECRET_KEY="sk_live_fixture";
    expect(sandboxPaymentsConfigured()).toBe(false);
    env.STRIPE_SECRET_KEY="sk_test_fixture";
    expect(sandboxPaymentsConfigured()).toBe(true);
  } finally { env.NODE_ENV=mode; env.STRIPE_SECRET_KEY=key; }
});
test("sandbox reads authoritative cart and never creates Woo orders", async () => {
  const env=process.env as Record<string,string|undefined>;
  const mode=env.NODE_ENV,key=env.STRIPE_SECRET_KEY, fetchOriginal=global.fetch;
  env.NODE_ENV="development";env.STRIPE_SECRET_KEY="sk_test_fixture";
  const stripe=getStripe(), createOriginal=stripe.checkout.sessions.create;
  const paths: string[]=[];
  let captured: unknown;
  global.fetch=(async (url) => {paths.push(String(url));return Response.json({items:[{name:"Fixture",quantity:2}],totals:{total_price:"3000",currency_code:"USD",currency_minor_unit:2},billing_address:{email:"test@example.com"}});}) as typeof fetch;
  stripe.checkout.sessions.create=(async (body: unknown) => {captured=body;return {url:"https://checkout.stripe.com/test",livemode:false};}) as unknown as typeof createOriginal;
  try {
    expect(await createWooSandboxSession("guest", "http://localhost:3000")).toBe("https://checkout.stripe.com/test");
    expect(paths).toEqual(["https://coastalvitality.us/wp-json/wc/store/v1/cart"]);
    expect(captured).toMatchObject({line_items:[{price_data:{unit_amount:3000}}],metadata:{sandbox:"woo-cart"}});
  } finally {global.fetch=fetchOriginal;stripe.checkout.sessions.create=createOriginal;env.NODE_ENV=mode;env.STRIPE_SECRET_KEY=key;}
});
