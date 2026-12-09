"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "./CartProvider";
import { checkoutProducts } from "@/data/products";
import { checkoutConfig, formatMoney, productImages } from "@/config/checkout";
import { checkoutCopy } from "@/data/checkout";
import styles from "./checkout.module.css";

export function OrderSummary({ cart = false }: { cart?: boolean }) {
  const { items } = useCart();
  const [coupon, setCoupon] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  function saveCoupon() {
    try {
      sessionStorage.setItem("coastal-checkout-coupon", coupon.trim());
      setCouponMessage("Code saved. Eligibility and discount are verified when you continue to payment.");
    } catch { setCouponMessage("Please enter your code directly on the Stripe payment page."); }
  }
  const subtotal = items.reduce((sum, item) => sum + checkoutProducts[item.productId].priceCents * item.quantity, 0);
  return <aside className={`${styles.summary} ${cart ? styles.cartSummary : ""}`} aria-label="Order summary">
    <h2 className={styles.summaryHeading}>{cart ? "Cart totals" : "Order summary"}</h2>
    {!cart && items.map(({ productId, quantity }) => {
      const product = checkoutProducts[productId];
      return <div key={productId} className={styles.summaryProduct}>
        <div className={styles.thumbnail}><Image src={productImages[productId]} alt={product.name} width={64} height={72} /><span>{quantity}</span></div>
        <div><h3>{product.name}</h3><p>{formatMoney(product.priceCents)}</p><small>{product.benefit}</small></div>
        <strong>{formatMoney(product.priceCents * quantity)}</strong>
      </div>;
    })}
    <details className={styles.coupon} open><summary>Add coupons</summary><div className={styles.couponEntry}><label><span>Enter code</span><input aria-label="Enter code" value={coupon} maxLength={100} onChange={(event) => { setCoupon(event.target.value); setCouponMessage(""); }} /></label><button type="button" disabled={!coupon.trim()} onClick={saveCoupon}>Apply</button></div><button type="button" className={styles.textLink} onClick={() => { try { sessionStorage.removeItem("coastal-checkout-coupon"); } catch {} setCoupon(""); setCouponMessage("Coupon cleared."); }}>Clear code</button>{couponMessage && <p role="status">{couponMessage}</p>}</details>
    <div className={styles.notice}><strong>DISCOUNT POLICY:</strong><p>{checkoutCopy.discountPolicy}</p></div>
    <dl className={styles.totals}><div><dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd></div><div><dt>Flat rate</dt><dd>{formatMoney(checkoutConfig.shippingCents)}</dd></div><div className={styles.total}><dt>{cart ? "Estimated total" : "Total"}</dt><dd>{formatMoney(subtotal + checkoutConfig.shippingCents)}</dd></div></dl>
    <p className={styles.muted}>USD. Any eligible discounts are shown before payment.</p>
    {cart ? <Link href="/checkout" className={styles.primary}>Proceed to checkout</Link> : <Link href="/cart" className={styles.textLink}>Edit cart</Link>}
  </aside>;
}

