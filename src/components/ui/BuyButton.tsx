"use client";

import { useRouter } from "next/navigation";
import { BrandIcon } from "@/components/ui/BrandIcon";
import { brandAssets } from "@/config/brand";
import { useCart } from "@/components/checkout/CartProvider";

export function BuyButton({ productId, label, className = "" }: { productId: string; label: string; className?: string }) {
  const { addItem, ready } = useCart();
  const router = useRouter();
  return <button type="button" disabled={!ready} onClick={() => { addItem(productId); router.push("/checkout"); }} className={`nv-btn-animate nv-btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--nv-primary)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--nv-primary-mid)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-accent)] disabled:opacity-70 sm:py-3 ${className}`}>
    <BrandIcon src={brandAssets.icons.cart} size={18} className="nv-icon-on-dark nv-btn-icon" alt="" />{label}
  </button>;
}
