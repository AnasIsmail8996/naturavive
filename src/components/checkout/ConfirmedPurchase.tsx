"use client";

import { useEffect } from "react";
import { completePurchase, type CartItem } from "./CartProvider";

export function ConfirmedPurchase({ sessionId, purchased }: { sessionId: string; purchased: CartItem[] }) {
  useEffect(() => { completePurchase(sessionId, purchased); }, [sessionId, purchased]);
  return null;
}
