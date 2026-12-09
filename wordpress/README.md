# Coastal checkout bridge

Source store: https://coastalvitality.us
Checkout app: https://coastalvitalitys.com (Vercel project `naturavive`)

The plugin transfers the existing WooCommerce cart, including variation IDs, quantities and coupons. WooCommerce remains authoritative for prices, shipping, validation, stock and orders. The custom checkout calls the Store API through a server proxy. Cart tokens are stored in an HttpOnly cookie; the redirect contains a random, single-use code valid for two minutes.

## Operation

1. Deploy this repository to Vercel and configure `STRIPE_SECRET_KEY` for the correct live Stripe account.
2. Install and activate the `coastal-checkout-bridge` plugin ZIP in WordPress. Public redirection defaults to disabled.
3. Visit WooCommerce > Checkout Bridge, then use the admin preview with a populated cart. Confirm variations, quantities, discounts, shipping and required checkout fields.
4. Complete an authorized payment verification before enabling public redirection. Do not certify age, legal terms or research purpose for someone else.
5. Enable the redirect only after verification. The settings page checks that the Vercel bridge is deployed. Redirect activation is independent of Stripe payment mode.

Native checkout escape: `/checkout/?coastal_native=1`. To roll back the redirect, clear the setting in WooCommerce > Checkout Bridge. Leave the plugin active to reconcile existing payment sessions.

## Payments and order source

WooCommerce creates the order using the `coastal_com` gateway. Stripe charges the authoritative WooCommerce order total. The session uses an idempotency key tied to the order, total and previous session. WooCommerce receives the session ID before the shopper is redirected to Stripe.

WooCommerce validates the Stripe session through a fixed HTTPS endpoint on the checkout app. The app checks the session's source, order ID and SHA-256 order-key proof; WordPress additionally compares amount and currency. Sandbox sessions never mark a production WooCommerce order paid. The return route performs immediate reconciliation; WP-Cron retries after one minute and then every 30 minutes, up to 48 attempts. **A working WordPress cron is required** for reconciliation when a shopper does not return from Stripe. This implementation does not install a Stripe webhook.

Order source and checkout domain appear in WooCommerce order details and administrator order emails. Native `.com` supplement purchases remain in the existing Stripe flow, identified with `store=coastalvitalitys.com`; they are not copied into WooCommerce.

## Verification performed

- Production build and TypeScript passed.
- Ten mocked checkout/API tests passed, including order-proof rejection and sandbox/live reconciliation behavior.
- PHP 8.4 syntax check passed.
- Admin preview transferred four lines / seven units, retaining Single and 5-Pack variants and the $800 total.
- Desktop and 320px mobile preview checked; no horizontal overflow.

Public redirection is enabled in version 1.0.1 at the user request. Normal checkout redirects with the existing cart to the custom site. Live payment/order-email verification is still required; the custom checkout shows its payment availability and native-checkout fallback while live Stripe is unconfigured.
## Local dummy-card testing

Run `npm run dev` with a Stripe test secret key. Imported Woo carts show LOCAL TEST MODE and Continue to test payment. The sandbox action reads the server cart total and creates a Stripe test session without creating a Woo order, reducing stock, sending order emails, or running fulfillment. The result page checks Stripe payment status and the current cart proof.

Sandbox mode is disabled in production and with live keys. Production Woo payment reconciliation continues to require a live paid session. Local sandbox testing therefore verifies cart, address, Stripe payment and return flow, not live Woo order fulfillment. Use Stripe card 4242 4242 4242 4242, a future expiry, and any three-digit CVC.
