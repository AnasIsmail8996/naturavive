"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CreditCard, LockKeyhole } from "lucide-react";
import { useCart } from "./CartProvider";
import { EmptyCart } from "./CommerceShell";
import { OrderSummary } from "./OrderSummary";
import { checkoutConfig, formatMoney, usStates } from "@/config/checkout";
import { checkoutCopy } from "@/data/checkout";
import { Toast } from "@/components/ui/Toast";
import styles from "./checkout.module.css";

export function CheckoutContent({ canceled = false }: { canceled?: boolean }) {
  const { items, ready } = useCart();
  const [apartment, setApartment] = useState(false);
  const [note, setNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) || "").trim();
    try {
      let couponCode = "";
      try { couponCode = sessionStorage.getItem("coastal-checkout-coupon") || ""; } catch { /* Optional coupon storage. */ }
      const response = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, couponCode, email: text("email"), shipping: { firstName: text("firstName"), lastName: text("lastName"), address: text("address"), apartment: text("apartment"), city: text("city"), state: text("state"), postalCode: text("postalCode"), country: "US", phone: text("phone") }, note: text("note") }),
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || "Unable to start payment. Please try again.");
      window.location.assign(result.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start payment. Please try again.");
      setBusy(false);
      inFlight.current = false;
    }
  }
  if (!ready) return <p role="status" className={styles.empty}>Loading checkout...</p>;
  if (!items.length) return <EmptyCart />;
  return <>{(error || canceled) && <Toast key={error || "canceled"} error={!!error} message={error || "Payment canceled. Your cart is saved."} />}
    <p className={styles.shippingNotice}>{checkoutCopy.shippingNotice}</p>
    {canceled && <p role="status" className={styles.notice}>Payment was canceled. Your cart is saved and you can try again.</p>}
    <div className={styles.grid}>
      <form onSubmit={submit} className={styles.form}>
        <fieldset disabled={busy}><legend>Contact information</legend>
          <Field name="email" label="Email address" type="email" autoComplete="email" maxLength={254} />
          <p className={styles.muted}>You are currently checking out as a guest.</p>
        </fieldset>
        <fieldset disabled={busy}><legend>Shipping address</legend>
          <label className={styles.field}><span>Country/Region</span><select name="country" autoComplete="shipping country"><option value="US">United States (US)</option></select></label>
          <div className={styles.fields}><Field name="firstName" label="First name" autoComplete="shipping given-name" /><Field name="lastName" label="Last name" autoComplete="shipping family-name" /></div>
          <Field name="address" label="Address" autoComplete="shipping address-line1" />
          {apartment ? <Field name="apartment" label="Apartment, suite, etc. (optional)" autoComplete="shipping address-line2" required={false} /> : <button className={styles.addApartment} type="button" onClick={() => setApartment(true)}>+ Add apartment, suite, etc.</button>}
          <div className={styles.fields}><Field name="city" label="City" autoComplete="shipping address-level2" /><label className={styles.field}><span>State</span><select name="state" required defaultValue="" autoComplete="shipping address-level1"><option value="" disabled>Select a state</option>{usStates.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}</select></label></div>
          <div className={styles.fields}><Field name="postalCode" label="ZIP Code" autoComplete="shipping postal-code" pattern="[0-9]{5}(-[0-9]{4})?" maxLength={10} /><Field name="phone" label="Phone (optional)" type="tel" autoComplete="shipping tel" required={false} maxLength={30} /></div>
          <p className={styles.muted}>Billing address is collected securely on the payment page.</p>
        </fieldset>
        <fieldset disabled={busy}><legend>Shipping options</legend><label className={styles.option}><span><input type="radio" name="shippingMethod" value="flat" defaultChecked />Flat rate</span><strong>{formatMoney(checkoutConfig.shippingCents)}</strong></label></fieldset>
        <fieldset disabled={busy}><legend>Payment options</legend><div className={styles.payment}><label className={styles.option}><span><input type="radio" name="paymentMethod" value="stripe" defaultChecked />Credit Card or Debit Card</span><CreditCard size={24} /></label><p><LockKeyhole size={17} aria-hidden="true" />{checkoutCopy.paymentNotice}</p></div></fieldset>
        <label className={styles.checkbox}><input type="checkbox" checked={note} onChange={(event) => setNote(event.target.checked)} disabled={busy} />Add a note to your order</label>
        {note && <label className={styles.field}><span>Order notes (optional)</span><textarea name="note" maxLength={500} rows={3} disabled={busy} /></label>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={styles.actions}><Link href="/cart" className={styles.textLink}>← Return to cart</Link><button className={styles.primary} type="submit" disabled={busy} aria-busy={busy}><LockKeyhole size={17} />{busy ? "Connecting to Stripe..." : "Continue to payment"}</button></div>
        <p className={styles.muted}>No charge is made until you confirm payment on Stripe.</p>
      </form><OrderSummary />
    </div>
  </>;
}

function Field({ name, label, type = "text", required = true, autoComplete, pattern, maxLength = 200 }: { name: string; label: string; type?: string; required?: boolean; autoComplete?: string; pattern?: string; maxLength?: number }) {
  return <label className={styles.field}><span>{label}</span><input name={name} type={type} required={required} autoComplete={autoComplete} pattern={pattern} maxLength={maxLength} placeholder={label} /></label>;
}

