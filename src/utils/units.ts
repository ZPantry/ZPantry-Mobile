// Single source of truth for ingredient units. Every screen that reads, compares or saves a unit goes through here,
// so "quả", "cái" and "piece" are always the same count unit and "g" never mismatches "gram".

const aliases: Record<string, string> = {
  g: "g", gram: "g", grams: "g",
  kg: "kg", kilogram: "kg", kilograms: "kg",
  ml: "ml", milliliter: "ml", milliliters: "ml",
  l: "l", lit: "l", "lít": "l", liter: "l", liters: "l",
  piece: "piece", pieces: "piece", "quả": "piece", qua: "piece", "cái": "piece", cai: "piece"
};

/** Canonical unit key stored and compared across the app (e.g. "quả" -> "piece"). Unknown units are kept lowercase. */
export function canonicalUnit(unit?: string | null): string {
  const key = (unit ?? "").trim().toLowerCase();
  return aliases[key] ?? key;
}

const families: Record<string, { family: "mass" | "volume" | "count"; factor: number }> = {
  g: { family: "mass", factor: 1 }, kg: { family: "mass", factor: 1000 },
  ml: { family: "volume", factor: 1 }, l: { family: "volume", factor: 1000 },
  piece: { family: "count", factor: 1 }
};

/** Convert between two units of the same family. Returns null when no safe ratio exists (e.g. "hộp" to "g"). */
export function convertQuantity(quantity: number, from: string, to: string): number | null {
  const a = families[canonicalUnit(from)], b = families[canonicalUnit(to)];
  if (!a || !b || a.family !== b.family) return null;
  return quantity * a.factor / b.factor;
}

export function unitLabel(unit: string): string {
  const key = canonicalUnit(unit);
  return ({ piece: "quả", l: "lít" } as Record<string, string>)[key] ?? unit.trim();
}

/** Options for the import review. Values are canonical; labels are what the user reads. */
export const unitOptions = [
  { value: "g", label: "g" }, { value: "kg", label: "kg" }, { value: "ml", label: "ml" },
  { value: "l", label: "lít" }, { value: "piece", label: "quả" },
  { value: "hộp", label: "hộp" }, { value: "chai", label: "chai" }, { value: "gói", label: "gói" }
] as const;

export function defaultQuantityForUnit(unit: string): string {
  const key = canonicalUnit(unit);
  return key === "g" || key === "ml" ? "100" : "1";
}
