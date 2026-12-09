"use client";

import { useSyncExternalStore } from "react";
import { getCheckoutProduct } from "@/data/products";
import { checkoutConfig } from "@/config/checkout";

export type CartItem = { productId: string; quantity: number };
const storageKey = "coastal-vitality-cart-v1";
const empty: CartItem[] = [];
let cachedRaw: string | null | undefined;
let cachedItems: CartItem[] = empty;
const listeners = new Set<() => void>();

function parseCart(raw: string | null): CartItem[] {
  try {
    const data: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return data.filter((item): item is CartItem => {
      if (!item || typeof item.productId !== "string" || !getCheckoutProduct(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > checkoutConfig.maxQuantity || seen.has(item.productId)) return false;
      seen.add(item.productId);
      return true;
    }).map(({ productId, quantity }) => ({ productId, quantity }));
  } catch { return []; }
}
function getSnapshot() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== cachedRaw) { cachedRaw = raw; cachedItems = parseCart(raw); }
  } catch { /* Use the in-memory cart when browser storage is disabled. */ }
  return cachedItems;
}
function getServerSnapshot(): CartItem[] | null { return null; }
function subscribe(listener: () => void) {
  listeners.add(listener);
  const sync = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) listener(); };
  window.addEventListener("storage", sync);
  return () => { listeners.delete(listener); window.removeEventListener("storage", sync); };
}
function update(items: CartItem[]) {
  cachedItems = items;
  cachedRaw = JSON.stringify(items);
  try { localStorage.setItem(storageKey, cachedRaw); } catch { /* Keep the in-memory cart. */ }
  listeners.forEach((listener) => listener());
}
function addItem(id: string) {
  if (!getCheckoutProduct(id)) return;
  const items = getSnapshot();
  update(items.some((item) => item.productId === id)
    ? items.map((item) => item.productId === id ? { ...item, quantity: Math.min(item.quantity + 1, checkoutConfig.maxQuantity) } : item)
    : [...items, { productId: id, quantity: 1 }]);
}
function setQuantity(id: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > checkoutConfig.maxQuantity) return;
  const items = getSnapshot();
  update(quantity === 0 ? items.filter((item) => item.productId !== id) : items.map((item) => item.productId === id ? { ...item, quantity } : item));
}
const completed = new Set<string>();
export function completePurchase(sessionId: string, purchased: CartItem[]) {
  if (completed.has(sessionId)) return;
  try { if (localStorage.getItem(`coastal-paid-${sessionId}`)) return; } catch { /* Memory marker remains available. */ }
  completed.add(sessionId);
  try { localStorage.setItem(`coastal-paid-${sessionId}`, "1"); } catch { /* Memory marker remains available. */ }
  update(getSnapshot().map((item) => ({ ...item, quantity: Math.max(0, item.quantity - (purchased.find((paid) => paid.productId === item.productId)?.quantity || 0)) })).filter((item) => item.quantity > 0));
}
export function useCart() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const items = snapshot ?? empty;
  return { items, ready: snapshot !== null, count: items.reduce((sum, item) => sum + item.quantity, 0), addItem, setQuantity };
}
