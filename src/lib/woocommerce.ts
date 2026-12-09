import { createHash, timingSafeEqual } from "node:crypto";
import { getStripe } from "./stripe";

export const WOO_ORIGIN = "https://coastalvitality.us";
export const CHECKOUT_ORIGIN = "https://coastalvitalitys.com";
export const WOO_COOKIE = "coastal_woo_cart";
export function wooAddress(value: unknown, billing = false) {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const fields = ["first_name", "last_name", "company", "address_1", "address_2", "city", "state", "postcode", "country", "phone", ...(billing ? ["email"] : [])];
  return Object.fromEntries(fields.map(field => [field, typeof input[field] === "string" ? input[field].trim() : ""]));
}
export function livePaymentsConfigured() {
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || "");
}
export class WooError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}
export async function wooRequest(path: string, body?: unknown, token?: string) {
  const response = await fetch(`${WOO_ORIGIN}/wp-json/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { "Cart-Token": token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000),
  });
  const data = await response.json();
  if (!response.ok) throw new WooError(typeof data.message === "string" ? data.message.replace(/<[^>]*>/g, "") : "Your cart could not be loaded. Please return to the store and try again.", response.status);
  return data;
}
export function orderProof(order: number, key: string) {
  return createHash("sha256").update(`${order}:${key}`).digest("hex");
}
export function validOrderInput(order: unknown, key: unknown): order is number {
  return typeof order === "number" && Number.isSafeInteger(order) && order > 0 && typeof key === "string" && /^wc_order_[A-Za-z0-9]{5,100}$/.test(key);
}
export async function verifiedWooSession(sessionId: string, order: number, key: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  const proof = orderProof(order, key);
  const actual = session.metadata?.wooProof || "";
  if (session.metadata?.source !== "coastalvitality.us" || session.metadata?.wooOrder !== String(order) || actual.length !== proof.length || !timingSafeEqual(Buffer.from(actual), Buffer.from(proof))) throw new WooError("Payment does not match this order.", 403);
  return session;
}
export function sameOrigin(request: Request) {
  const expected = process.env.NODE_ENV === "development" ? new URL(request.url).origin : CHECKOUT_ORIGIN;
  return request.headers.get("origin") === expected;
}
