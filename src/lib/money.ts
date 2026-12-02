const MAX_AMOUNT_MYR = 10_000_000;

/**
 * Parses an incoming MYR amount from numbers or formatted strings (such as iOS
 * Wallet / Apple Shortcuts outputs like "RM 18.50", "MYR 1,234.00", "RM12.9",
 * or plain numbers like 18.5) into exact integer sen.
 *
 * Returns null if the input is empty, non-numeric, zero, negative, or out of bounds.
 */
export function parseMyrAmountToSen(input: unknown): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0 || input > MAX_AMOUNT_MYR) {
      return null;
    }
    return Math.round(input * 100);
  }

  if (typeof input !== "string") {
    return null;
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  // Reject explicit negative amounts
  if (/^-/.test(trimmed) || /^\(.*\)$/.test(trimmed)) {
    return null;
  }

  // Strip currency codes/symbols (RM, MYR, $, etc.) and spaces/commas
  let cleaned = trimmed
    .replace(/\b(MYR|RM)\b/gi, "")
    .replace(/^RM/i, "")
    .replace(/[$£€¥₹,\s]/g, "")
    .trim();

  // If still contains stray non-numeric characters, try extracting the first decimal number
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
    if (!match) return null;
    cleaned = match[1];
  }

  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT_MYR) {
    return null;
  }

  return Math.round(value * 100);
}

/**
 * Formats integer sen into a clean Malaysian Ringgit string, e.g. "RM 18.50".
 */
export function formatMyr(sen: number, options?: { compact?: boolean }): string {
  const safeSen = Number.isFinite(sen) ? sen : 0;
  const amount = safeSen / 100;
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);

  if (options?.compact && abs >= 1000) {
    return `${sign}RM ${(abs / 1000).toFixed(1)}k`;
  }

  const formatted = new Intl.NumberFormat("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);

  return `${sign}RM ${formatted}`;
}

/**
 * Formats integer sen into an editable numeric string like "18.50".
 */
export function senToDecimalString(sen: number): string {
  return (sen / 100).toFixed(2);
}
