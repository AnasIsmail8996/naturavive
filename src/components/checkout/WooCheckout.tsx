/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CreditCard, LockKeyhole } from "lucide-react";
import { Toast } from "@/components/ui/Toast";
import { wooCheckoutLabel } from "@/lib/woo-checkout-label";
import styles from "./checkout.module.css";

type Address = Record<string, string>;
type ExtraField = { id: string; label: string; type: string; required: boolean; location: string; options: { value: string; label: string }[] };
type Config = { fields: ExtraField[]; countries: Record<string, string>; states: Record<string, Record<string, string>>; livePayments: boolean; testPayments: boolean };
type Totals = { currency_code: string; currency_minor_unit: number; total_price: string; total_items: string; total_shipping: string; total_tax: string; total_discount: string; total_fees: string };
type Cart = {
  items: { key: string; id: number; sku?: string; name: string; quantity: number; images: { src: string }[]; variation: { attribute: string; value: string }[]; totals: { line_total: string }; prices: { price: string } }[];
  totals: Totals; shipping_address: Address; billing_address: Address;
  coupons: { code: string }[]; needs_shipping: boolean;
  shipping_rates: { package_id: number; shipping_rates: { rate_id: string; name: string; price: string; selected: boolean }[] }[];
};
const STORE = "https://coastalvitality.us";
// WooCommerce returns HTML entities. Decode into plain text, never rendered HTML.
function decodeText(text: string) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}
async function cartAction(action: string, data: unknown) {
  const response = await fetch("/api/woocommerce/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, data }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to update checkout.");
  return result;
}
export function WooCheckout({ expired, canceled, paymentError, verificationPending }: { expired?: boolean; canceled?: boolean; paymentError?: boolean; verificationPending?: boolean }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [error, setError] = useState(expired ? "This checkout link expired. Return to your cart and try again." : "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [coupon, setCoupon] = useState("");
  const [address, setAddress] = useState<Address>({ country: "US" });
  const [billing, setBilling] = useState<Address>({ country: "US" });
  const [sameBilling, setSameBilling] = useState(true);
  const [extras, setExtras] = useState<Record<string, string | boolean>>({});
  const [reviewed, setReviewed] = useState(false);
  const [note, setNote] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    if (expired) return;
    const controller = new AbortController();
    fetch("/api/woocommerce/cart", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load checkout.");
      result.cart.items = result.cart.items.map((item: Cart["items"][number]) => ({ ...item, name: decodeText(item.name), variation: item.variation.map(variant => ({ attribute: decodeText(variant.attribute), value: decodeText(variant.value) })) }));
      result.config.countries = Object.fromEntries(Object.entries(result.config.countries as Record<string, string>).map(([code, name]) => [code, decodeText(name)]));
      setCart(result.cart); setConfig(result.config);
      setAddress({ ...result.cart.shipping_address, country: result.cart.shipping_address.country || "US", email: result.cart.billing_address.email || "" });
      setBilling({ ...result.cart.billing_address, country: result.cart.billing_address.country || "US" });
    }).catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [expired]);
  async function mutate(action: string, data: unknown) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    try { const result = await cartAction(action, data); result.items = result.items.map((item: Cart["items"][number]) => ({ ...item, name: decodeText(item.name) })); setCart(result); setReviewed(false); setNotice(action === "coupon" ? "Coupon applied." : action === "removeCoupon" ? "Coupon removed." : "Shipping updated."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    const customerNote = String(new FormData(event.currentTarget).get("note") || "");
    try {
      const addresses = { shipping_address: address, billing_address: { ...(sameBilling ? address : billing), email: address.email, phone: address.phone || billing.phone || "" } };
      if (!reviewed) {
        const updated = await cartAction("address", addresses);
        updated.items = updated.items.map((item: Cart["items"][number]) => ({ ...item, name: decodeText(item.name) }));
        setCart(updated); setReviewed(true); setNotice("Order total updated. You can continue to payment.");
      } else {
        const result = await cartAction(config?.testPayments ? "sandbox" : "checkout", { ...addresses, additional_fields: extras, customer_note: customerNote });
        if (config?.testPayments) {
          const testDestination = new URL(result.testUrl);
          if (testDestination.origin !== "https://checkout.stripe.com") throw new Error("Invalid sandbox checkout URL.");
          window.location.assign(testDestination.href);
          return;
        }
        const destination = new URL(result.payment_result?.redirect_url);
        if (destination.origin !== "https://coastalvitalitys.com" || destination.pathname !== "/api/woocommerce/pay") throw new Error("Payment could not be started. Please return to your cart and try again.");
        window.location.assign(destination.href);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (!cart || !config) return <div className={styles.empty}>{error ? <p role="alert" className={styles.error}>{error}</p> : <p role="status">Loading your cart from coastalvitality.us...</p>}<a href={`${STORE}/cart/`} className={styles.textLink}>Return to cart</a></div>;
  if (!cart.items.length) return <div className={styles.empty}><h2>Your cart is empty</h2><a href={`${STORE}/shop/`} className={styles.primary}>Continue shopping</a></div>;
  const money = (amount: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cart.totals.currency_code }).format(Number(amount || 0) / 10 ** cart.totals.currency_minor_unit);
  function changeAddress(value: Address) { setAddress(value); setReviewed(false); }
  return <>
    {(error || notice || canceled || paymentError || verificationPending) && <Toast key={error || notice || String(canceled) + String(paymentError) + String(verificationPending)} error={!!error || !!paymentError} message={error || notice || (paymentError ? "Payment is unavailable. No charge was made." : verificationPending ? "Payment verification is pending. Check your receipt before retrying." : "Payment canceled. Your cart is saved.")} />}
    {config.testPayments && <p role="status" className={styles.notice}>LOCAL TEST MODE. Use Stripe dummy card 4242 4242 4242 4242. No real charge, WooCommerce order or shipment will be created.</p>}
    {!config.livePayments && !config.testPayments && <p role="status" className={styles.notice}>Card payment on this checkout is being configured. You can review your cart here or <a href={`${STORE}/checkout/?coastal_native=1`} className={styles.textLink}>complete checkout at the store</a>.</p>}
    {canceled && <p className={styles.notice}>Payment was canceled. Your cart is saved.</p>}
    {paymentError && <p role="alert" className={styles.error}>Payment is temporarily unavailable. Your order has not been charged. Please try again or <a href={`${STORE}/checkout/?coastal_native=1`}>return to the store checkout</a>.</p>}
    {verificationPending && <p role="status" className={styles.notice}>Payment verification is pending. Please check your email or your store account before trying another payment.</p>}
    <div className={styles.grid}>
      <form className={styles.form} onSubmit={submit}>
        <fieldset disabled={busy}><legend>Contact information</legend><label className={styles.field}><span>Email address</span><input type="email" autoComplete="email" required value={address.email || ""} maxLength={254} onChange={event => changeAddress({ ...address, email: event.target.value })} /></label></fieldset>
        <fieldset disabled={busy}><legend>Shipping address</legend><AddressFields address={address} change={changeAddress} config={config} prefix="shipping" /><label className={styles.checkbox}><input type="checkbox" checked={sameBilling} onChange={event => { setSameBilling(event.target.checked); setReviewed(false); }} />Use same address for billing</label></fieldset>
        {!sameBilling && <fieldset disabled={busy}><legend>Billing address</legend><AddressFields address={billing} change={value => { setBilling(value); setReviewed(false); }} config={config} prefix="billing" /></fieldset>}
        <fieldset disabled={busy}><legend>Shipping options</legend>{cart.shipping_rates.flatMap(pack => pack.shipping_rates.map(rate => <label className={styles.option} key={`${pack.package_id}:${rate.rate_id}`}><span><input type="radio" name={`shipping-${pack.package_id}`} checked={rate.selected} onChange={() => mutate("shipping", { package_id: pack.package_id, rate_id: rate.rate_id })} />{rate.name}</span><strong>{money(rate.price)}</strong></label>))}{cart.needs_shipping && !cart.shipping_rates.some(pack => pack.shipping_rates.length) && <p className={styles.muted}>Enter your address and review totals to see available shipping options.</p>}</fieldset>
        <fieldset disabled={busy}><legend>Payment options</legend><div className={styles.payment}><label className={styles.option}><span><input type="radio" defaultChecked name="payment" />Credit Card or Debit Card</span><CreditCard size={24} /></label><p><LockKeyhole size={17} />Complete your payment securely on Stripe.</p></div></fieldset>
        {!config.testPayments && config.fields.length > 0 && <fieldset disabled={busy}><legend>Order information</legend><p className={styles.muted}><a href={`${STORE}/terms-conditions/`} target="_blank" rel="noreferrer">Terms & Conditions</a> · <a href={`${STORE}/privacy-policy/`} target="_blank" rel="noreferrer">Privacy Policy</a></p>{config.fields.map(field => <ExtraInput key={field.id} field={{ ...field, required: field.required && reviewed }} value={extras[field.id]} onChange={value => setExtras(previous => ({ ...previous, [field.id]: value }))} />)}</fieldset>}
        <label className={styles.checkbox}><input type="checkbox" checked={note} onChange={event => setNote(event.target.checked)} />Add a note to your order</label>
        {note && <label className={styles.field}><span>Order notes (optional)</span><textarea name="note" maxLength={500} /></label>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {reviewed && <p role="status" className={styles.notice}>Your total is {money(cart.totals.total_price)}. Review your order, then continue to payment.</p>}
        <div className={styles.actions}><a href={`${STORE}/cart/`} className={styles.textLink}>← Return to cart</a><button className={styles.primary} disabled={busy || verificationPending} type="submit">{busy ? "Updating checkout..." : reviewed ? (config.testPayments ? "Continue to test payment" : "Continue to payment") : "Review order total"}</button></div>
      </form>
      <aside className={styles.summary} aria-label="Order summary"><h2 className={styles.summaryHeading}>Order summary</h2>
        {cart.items.map(item => {
          const label = wooCheckoutLabel(item.name);
          const sku = item.sku?.trim();
          const reference = sku ? `SKU: ${sku}` : Number.isSafeInteger(item.id) && item.id > 0 ? `Item ID: ${item.id}` : null;
          return <div key={item.key} className={styles.summaryProduct}>
            <div className={styles.thumbnail}>
              {item.images[0] && <img src={item.images[0].src} alt="" width={58} height={68} referrerPolicy="no-referrer" />}
              <span>{item.quantity}</span>
            </div>
            <div className={styles.wooSummaryDetails}>
              <div className={styles.wooSummaryHeadline}>
                <h3>{reference ?? label}</h3>
                <strong>{money(item.totals.line_total)}</strong>
              </div>
              {reference && <p>{label}</p>}
              {item.quantity > 1 && <small className="block">{money(item.prices.price)} each</small>}
              {item.variation.map(variant => <small key={variant.attribute}>{variant.attribute}: {variant.value}<br /></small>)}
            </div>
          </div>;
        })}
        <details className={styles.coupon} open><summary>Add coupons</summary><div className={styles.couponEntry}><label><span>Enter code</span><input value={coupon} aria-label="Enter code" maxLength={100} onChange={event => setCoupon(event.target.value)} /></label><button type="button" disabled={busy || !coupon.trim()} onClick={() => mutate("coupon", { code: coupon.trim() })}>Apply</button></div>{cart.coupons.map(item => <button key={item.code} className={styles.textLink} type="button" disabled={busy} onClick={() => mutate("removeCoupon", { code: item.code })}>Remove {item.code}</button>)}</details>
        <dl className={styles.totals}>{[["Subtotal", cart.totals.total_items], ["Discount", `-${cart.totals.total_discount}`], ["Shipping", cart.totals.total_shipping], ["Fees", cart.totals.total_fees], ["Tax", cart.totals.total_tax]].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{money(amount)}</dd></div>)}<div className={styles.total}><dt>Total</dt><dd>{money(cart.totals.total_price)}</dd></div></dl>
        <p className={styles.muted}>Shopping at coastalvitality.us. Secure checkout at coastalvitalitys.com.</p><a href={`${STORE}/cart/`} className={styles.textLink}>Edit cart</a>
      </aside>
    </div>
  </>;
}
function AddressFields({ address, change, config, prefix }: { address: Address; change: (value: Address) => void; config: Config; prefix: string }) {
  const states = config.states[address.country] || {};
  const field = (name: string, label: string, autoComplete: string, required = true) => <label className={styles.field}><span>{label}</span><input required={required} autoComplete={`${prefix} ${autoComplete}`} value={address[name] || ""} maxLength={200} onChange={event => change({ ...address, [name]: event.target.value })} /></label>;
  return <><label className={styles.field}><span>Country/Region</span><select required value={address.country} onChange={event => change({ ...address, country: event.target.value, state: "" })}>{Object.entries(config.countries).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label><div className={styles.fields}>{field("first_name", "First name", "given-name")}{field("last_name", "Last name", "family-name")}</div>{field("address_1", "Address", "address-line1")}{field("address_2", "Apartment, suite, etc. (optional)", "address-line2", false)}<div className={styles.fields}>{field("city", "City", "address-level2")}{Object.keys(states).length ? <label className={styles.field}><span>State</span><select required value={address.state || ""} onChange={event => change({ ...address, state: event.target.value })}><option value="">Select a state</option>{Object.entries(states).map(([code, name]) => <option value={code} key={code}>{name}</option>)}</select></label> : field("state", "State / region", "address-level1", false)}</div><div className={styles.fields}>{field("postcode", "ZIP / Postal code", "postal-code")}{field("phone", "Phone (optional)", "tel", false)}</div></>;
}
function ExtraInput({ field, value, onChange }: { field: ExtraField; value?: string | boolean; onChange: (value: string | boolean) => void }) {
  if (field.type === "checkbox") return <label className={styles.checkbox}><input type="checkbox" required={field.required} checked={value === true} onChange={event => onChange(event.target.checked)} />{field.label}</label>;
  return <label className={styles.field}><span>{field.label}</span>{field.type === "select" ? <select required={field.required} value={String(value || "")} onChange={event => onChange(event.target.value)}><option value="">Select an option</option>{field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : <input required={field.required} value={String(value || "")} maxLength={1000} onChange={event => onChange(event.target.value)} />}</label>;
}
