export function wooCheckoutLabel(name: string): string {
  const label = name.trim().replace(/\s+/g, " ");
  // The two Parrox listings have different catalog titles but both describe 30 mL water.
  const water = label.match(/^Parrox Bacteriostatic Water(?: \(30\s*mL\)|\s*\|\s*30\s*mL Research)$/i);
  if (water) return "Bacteriostatic Water, 30 mL";

  // Keep product qualifiers and strengths so customers can identify the exact item.
  return label
    .replace(/\bGLUTATHIONE\b/g, "Glutathione")
    .replace(/\bIPAMORELIN\b/g, "Ipamorelin")
    .replace(/(\d)\s*(mg|ml|mcg)\b/gi, (_, amount: string, unit: string) =>
      `${amount} ${unit.toLowerCase() === "ml" ? "mL" : unit.toLowerCase()}`
    );
}
