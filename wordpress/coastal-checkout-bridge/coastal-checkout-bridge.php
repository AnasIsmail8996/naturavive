<?php
/**
 * Plugin Name: Coastal Checkout Bridge
 * Description: Transfers the WooCommerce cart to coastalvitalitys.com and reconciles verified Stripe payments.
 * Version: 1.0.0
 * Requires Plugins: woocommerce
 */
defined('ABSPATH') || exit;

define('CCB_DESTINATION', 'https://coastalvitalitys.com');

add_action('plugins_loaded', function () {
    if (!class_exists('WC_Payment_Gateway')) return;
    class CCB_Gateway extends WC_Payment_Gateway {
        public function __construct() {
            $this->id = 'coastal_com';
            $this->method_title = 'Coastal custom checkout';
            $this->title = 'Credit Card or Debit Card';
            $this->enabled = 'yes';
            $this->supports = array('products');
        }
        public function is_available() {
            return defined('REST_REQUEST') && REST_REQUEST && !empty($_SERVER['HTTP_CART_TOKEN']);
        }
        public function process_payment($order_id) {
            $order = wc_get_order($order_id);
            if (!$order || !$order->needs_payment()) return array('result' => 'failure');
            $order->update_meta_data('_coastal_order_source', 'coastalvitality.us');
            $order->update_meta_data('_coastal_checkout_site', 'coastalvitalitys.com');
            $order->save();
            return array('result' => 'success', 'redirect' => CCB_DESTINATION . '/api/woocommerce/pay?order=' . $order_id . '&key=' . rawurlencode($order->get_order_key()));
        }
    }
    add_filter('woocommerce_payment_gateways', function ($gateways) { $gateways[] = 'CCB_Gateway'; return $gateways; });
});

add_action('template_redirect', function () {
    if (!function_exists('is_checkout') || !is_checkout() || is_wc_endpoint_url() || $_SERVER['REQUEST_METHOD'] !== 'GET') return;
    if (isset($_GET['coastal_native'])) return;
    $preview = current_user_can('manage_woocommerce') && isset($_GET['coastal_preview']);
    if (!get_option('ccb_enabled', false) && !$preview) return;
    if (!WC()->cart || WC()->cart->is_empty()) return;
    if (!class_exists('Automattic\WooCommerce\StoreApi\Utilities\CartTokenUtils')) return;
    WC()->cart->calculate_totals();
    WC()->session->save_data();
    $token = \Automattic\WooCommerce\StoreApi\Utilities\CartTokenUtils::get_cart_token((string) WC()->session->get_customer_id());
    $code = bin2hex(random_bytes(32));
    set_transient('ccb_' . hash('sha256', $code), $token, 120);
    nocache_headers();
    header('Referrer-Policy: no-referrer');
    wp_redirect(CCB_DESTINATION . '/api/woocommerce/import?code=' . $code, 302);
    exit;
}, 20);

function ccb_order($request) {
    $order = wc_get_order(absint($request['order']));
    $key = (string) $request->get_param('key');
    if (!$order || !$key || !hash_equals($order->get_order_key(), $key) || $order->get_payment_method() !== 'coastal_com') return new WP_Error('invalid_order', 'Order could not be verified.', array('status' => 403));
    return $order;
}

add_action('rest_api_init', function () {
    register_rest_route('coastal-bridge/v1', '/config', array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => function () {
        $fields = array();
        $service = \Automattic\WooCommerce\Blocks\Package::container()->get(\Automattic\WooCommerce\Blocks\Domain\Services\CheckoutFields::class);
        foreach ($service->get_additional_fields() as $id => $field) {
            $fields[] = array('id' => $id, 'label' => wp_strip_all_tags($field['label']), 'type' => $field['type'], 'required' => !empty($field['required']), 'location' => $field['location'], 'options' => isset($field['options']) ? $field['options'] : array());
        }
        return array('fields' => $fields, 'countries' => WC()->countries->get_shipping_countries(), 'states' => WC()->countries->get_states());
    }));
    register_rest_route('coastal-bridge/v1', '/exchange', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => function ($request) {
        $code = (string) $request->get_param('code');
        if (!preg_match('/^[a-f0-9]{64}$/', $code)) return new WP_Error('invalid_code', 'Invalid checkout link.', array('status' => 400));
        $name = 'ccb_' . hash('sha256', $code);
        if (!add_option($name . '_lock', time(), '', false)) return new WP_Error('used_code', 'Checkout link already used.', array('status' => 410));
        $token = get_transient($name);
        delete_transient($name);
        delete_option($name . '_lock');
        if (!$token) return new WP_Error('expired_code', 'Checkout link expired. Return to your cart and try again.', array('status' => 410));
        $response = new WP_REST_Response(array('cartToken' => $token));
        $response->header('Cache-Control', 'no-store');
        return $response;
    }));
    register_rest_route('coastal-bridge/v1', '/order/(?P<order>\d+)', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => function ($request) {
        $order = ccb_order($request);
        if (is_wp_error($order)) return $order;
        $lines = array();
        foreach ($order->get_items() as $item) $lines[] = array('name' => $item->get_name(), 'quantity' => $item->get_quantity(), 'amount' => (int) round(((float) $item->get_total() + (float) $item->get_total_tax()) * 100));
        $response = new WP_REST_Response(array('id' => $order->get_id(), 'needsPayment' => $order->needs_payment(), 'currency' => strtolower($order->get_currency()), 'total' => (int) round((float) $order->get_total() * 100), 'lines' => $lines, 'shipping' => $order->get_address('shipping'), 'billing' => $order->get_address('billing'), 'sessionId' => $order->get_meta('_ccb_stripe_session')));
        $response->header('Cache-Control', 'no-store');
        return $response;
    }));
    register_rest_route('coastal-bridge/v1', '/order/(?P<order>\d+)/session', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => function ($request) {
        $order = ccb_order($request);
        if (is_wp_error($order)) return $order;
        $session = (string) $request->get_param('sessionId');
        if (!preg_match('/^cs_(test_|live_)?[a-zA-Z0-9]+$/', $session)) return new WP_Error('invalid_session', 'Invalid payment session.', array('status' => 400));
        $result = ccb_verify_payment($order, $session);
        if (is_wp_error($result)) return $result;
        $order->update_meta_data('_ccb_stripe_session', $session);
        $order->save();
        if (!$order->is_paid() && !wp_next_scheduled('ccb_check_payment', array($order->get_id(), 0))) wp_schedule_single_event(time() + 60, 'ccb_check_payment', array($order->get_id(), 0));
        return array('ok' => true, 'paid' => $order->is_paid());
    }));
});

function ccb_verify_payment($order, $session) {
    $response = wp_remote_post(CCB_DESTINATION . '/api/woocommerce/payment-status', array('timeout' => 25, 'headers' => array('Content-Type' => 'application/json'), 'body' => wp_json_encode(array('sessionId' => $session, 'order' => $order->get_id(), 'key' => $order->get_order_key()))));
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) return new WP_Error('payment_unverified', 'Payment verification is temporarily unavailable.', array('status' => 503));
    $data = json_decode(wp_remote_retrieve_body($response), true);
    if (empty($data['verified']) || (int) $data['amount'] !== (int) round((float) $order->get_total() * 100) || $data['currency'] !== strtolower($order->get_currency())) return new WP_Error('payment_mismatch', 'Payment does not match this order.', array('status' => 409));
    if (!empty($data['paid']) && !$order->is_paid()) {
        $order->payment_complete(sanitize_text_field($data['transaction']));
        $order->add_order_note('Stripe payment verified on coastalvitalitys.com. Shopping source: coastalvitality.us.');
    }
    return true;
}

add_action('ccb_check_payment', function ($id, $attempt) {
    $order = wc_get_order($id);
    if (!$order || $order->is_paid() || $attempt >= 48) return;
    $session = $order->get_meta('_ccb_stripe_session');
    if (!$session) return;
    ccb_verify_payment($order, $session);
    if (!$order->is_paid()) wp_schedule_single_event(time() + 1800, 'ccb_check_payment', array($id, $attempt + 1));
}, 10, 2);

add_action('woocommerce_admin_order_data_after_billing_address', function ($order) {
    if ($order->get_meta('_coastal_order_source')) echo '<p><strong>Order source:</strong> ' . esc_html($order->get_meta('_coastal_order_source')) . '<br><strong>Checkout:</strong> coastalvitalitys.com</p>';
});
add_filter('woocommerce_email_order_meta_fields', function ($fields, $sent_to_admin, $order) {
    if ($sent_to_admin && $order->get_meta('_coastal_order_source')) $fields['coastal_source'] = array('label' => 'Order source', 'value' => $order->get_meta('_coastal_order_source') . ' (checkout: coastalvitalitys.com)');
    return $fields;
}, 10, 3);

add_action('admin_menu', function () {
    add_submenu_page('woocommerce', 'Coastal checkout bridge', 'Checkout Bridge', 'manage_woocommerce', 'coastal-checkout-bridge', function () {
        if (isset($_POST['ccb_save'])) {
            check_admin_referer('ccb_settings');
            $enable = !empty($_POST['ccb_enabled']);
            $check = $enable ? wp_remote_get(CCB_DESTINATION . '/api/woocommerce/status', array('timeout' => 15)) : null;
            $ready = !$enable || (!is_wp_error($check) && wp_remote_retrieve_response_code($check) === 200 && !empty(json_decode(wp_remote_retrieve_body($check), true)['livePayments']));
            if ($ready) {
                update_option('ccb_enabled', $enable);
                echo '<div class="notice notice-success"><p>Checkout bridge settings saved.</p></div>';
            } else echo '<div class="notice notice-error"><p>Public redirection was not enabled. Deploy the checkout and configure live Stripe payments on Vercel first.</p></div>';
        }
        echo '<div class="wrap"><h1>Coastal Checkout Bridge</h1><p>Destination: https://coastalvitalitys.com/checkout</p><p>Test the complete flow before enabling public redirection. Native checkout remains available at /checkout/?coastal_native=1.</p><form method="post">';
        wp_nonce_field('ccb_settings');
        echo '<label><input type="checkbox" name="ccb_enabled" value="1" ' . checked(get_option('ccb_enabled', false), true, false) . '> Redirect customer checkout to coastalvitalitys.com</label>';
        submit_button('Save settings', 'primary', 'ccb_save');
        echo '</form><p><a class="button" href="' . esc_url(home_url('/checkout/?coastal_preview=1')) . '">Test checkout with current cart (admin only)</a></p></div>';
    });
});
