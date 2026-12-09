import { checkoutConfig, usStates } from "@/config/checkout";
import { getCheckoutProduct } from "@/data/products";

export type CheckoutInput = {
  items: { productId: string; quantity: number }[];
  email: string;
  shipping: { firstName: string; lastName: string; address: string; apartment: string; city: string; state: string; postalCode: string; country: "US"; phone: string };
  note: string;
};
export function validateCheckout(input: unknown): CheckoutInput | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 4) return null;
  const seen = new Set<string>();
  const items: CheckoutInput["items"] = [];
  for (const item of body.items) {
    if (!item || typeof item.productId !== "string" || !getCheckoutProduct(item.productId) || seen.has(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > checkoutConfig.maxQuantity) return null;
    seen.add(item.productId);
    items.push({ productId: item.productId, quantity: item.quantity });
  }
  if (typeof body.email !== "string" || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return null;
  if (!body.shipping || typeof body.shipping !== "object") return null;
  const address = body.shipping as Record<string, unknown>;
  const text = (key: string, required = true, max = 200) => {
    const value = address[key];
    if (value === undefined && !required) return "";
    if (typeof value !== "string" || value.length > max || (required && !value.trim())) return null;
    return value.trim();
  };
  const firstName = text("firstName"), lastName = text("lastName"), street = text("address"), apartment = text("apartment", false), city = text("city"), state = text("state"), postalCode = text("postalCode"), phone = text("phone", false, 30);
  if (firstName === null || lastName === null || street === null || apartment === null || city === null || state === null || postalCode === null || phone === null || address.country !== "US" || !usStates.some((item) => item.code === state) || !/^\d{5}(-\d{4})?$/.test(postalCode)) return null;
  if (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 500)) return null;
  return { items, email: body.email.trim(), shipping: { firstName, lastName, address: street, apartment, city, state, postalCode, country: "US", phone }, note: typeof body.note === "string" ? body.note.trim() : "" };
}
