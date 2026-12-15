export function wooCheckoutLabel(item: { sku?: string; id: number; key: string }) {
  const sku = item.sku?.trim();
  if (sku) return "SKU: " + sku;
  return "Item ID: " + (Number.isSafeInteger(item.id) && item.id > 0 ? item.id : item.key);
}
