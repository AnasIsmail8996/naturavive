import type { Metadata } from "next";
import { CommerceShell } from "@/components/checkout/CommerceShell";
import { CartContent } from "@/components/checkout/CartContent";

export const metadata: Metadata = { title: "Cart", robots: { index: false, follow: false } };
export default function CartPage() {
  return <CommerceShell title="Cart"><CartContent /></CommerceShell>;
}
