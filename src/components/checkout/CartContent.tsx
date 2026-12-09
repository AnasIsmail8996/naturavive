"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "./CartProvider";
import { EmptyCart } from "./CommerceShell";
import { OrderSummary } from "./OrderSummary";
import { checkoutProducts } from "@/data/products";
import { checkoutConfig, formatMoney, productImages } from "@/config/checkout";
import styles from "./checkout.module.css";

export function CartContent() {
  const { items, ready, setQuantity, addItem } = useCart();
  if (!ready) return <p role="status" className={styles.empty}>Loading your cart...</p>;
  if (!items.length) return <EmptyCart />;
  return <div className={styles.grid}><section aria-label="Products in cart">
    <div className={styles.cartHeading}><span>Product</span><span>Total</span></div>
    {items.map(({ productId, quantity }) => {
      const product = checkoutProducts[productId];
      return <article className={styles.cartProduct} key={productId}>
        <Image src={productImages[productId]} alt={product.name} width={92} height={104} />
        <div><h2>{product.name}</h2><p>{formatMoney(product.priceCents)}</p><small>{product.benefit}</small>
          <div className={styles.quantityRow}><div className={styles.quantity}>
            <button type="button" disabled={quantity === 1} aria-label={`Reduce quantity of ${product.name}`} onClick={() => setQuantity(productId, quantity - 1)}><Minus size={16} /></button>
            <input aria-label={`Quantity of ${product.name}`} type="number" min={1} max={checkoutConfig.maxQuantity} value={quantity} onChange={(event) => { const value = Number(event.target.value); if (value >= 1) setQuantity(productId, value); }} />
            <button type="button" disabled={quantity === checkoutConfig.maxQuantity} aria-label={`Increase quantity of ${product.name}`} onClick={() => setQuantity(productId, quantity + 1)}><Plus size={16} /></button>
          </div><button className={styles.remove} aria-label={`Remove ${product.name} from cart`} onClick={() => setQuantity(productId, 0)}><Trash2 size={18} /></button></div>
        </div><strong>{formatMoney(product.priceCents * quantity)}</strong>
      </article>;
    })}
    <section className={styles.suggestions}><h2>You may be interested in...</h2><div className={styles.suggestionList}>{Object.values(checkoutProducts).filter((product) => !items.some((item) => item.productId === product.id)).slice(0, 2).map((product) => <article className={styles.suggestion} key={product.id}><Image src={productImages[product.id]} alt={product.name} width={64} height={80} /><div><h3>{product.name}</h3><p>{formatMoney(product.priceCents)}</p><button type="button" onClick={() => addItem(product.id)}>Add to cart</button></div></article>)}</div></section>
    <Link href="/#products" className={styles.textLink}>← Continue shopping</Link>
  </section><OrderSummary cart /></div>;
}
