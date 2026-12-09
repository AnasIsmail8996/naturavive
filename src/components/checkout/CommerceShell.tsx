import type { ReactNode } from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { checkoutCopy } from "@/data/checkout";
import styles from "./checkout.module.css";
import { Roboto, DM_Serif_Display } from "next/font/google";

const bodyFont = Roboto({ subsets: ["latin"], variable: "--checkout-body", display: "swap" });
const headingFont = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--checkout-heading", display: "swap" });

export function CommerceShell({ title, children, storeCart = false }: { title: string; children: ReactNode; storeCart?: boolean }) {
  return <><Header commerce storeCart={storeCart} /><main className={`${styles.page} ${bodyFont.variable} ${headingFont.variable}`}>
    <div className={styles.banner}><h1>{title}</h1><span /></div>
    <div className={`${styles.container} ${title === "Cart" ? styles.cartContainer : ""}`}>{children}</div>
  </main><Footer /></>;
}
export function EmptyCart() {
  return <div className={styles.empty}><ShoppingBag size={44} aria-hidden="true" /><h2>{checkoutCopy.emptyTitle}</h2><p>{checkoutCopy.emptyDescription}</p><Link className={styles.primary} href="/#products">Browse products</Link></div>;
}
