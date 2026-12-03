const MAX_AMOUNT_MYR = 10_000_000;

export interface ParseAmountOptions {
  /**
   * Apple Wallet Transaction automations sometimes report outgoing purchases
   * as negative amounts (e.g. "-RM 12.50" or "−12.50"). When true, leading
   * minus signs are treated as positive spending amounts.
   */
  allowAbsolute?: boolean;
}

/**
 * Parses an incoming MYR amount from numbers or formatted strings (such as iOS
 * Wallet / Apple Shortcuts outputs like "RM 18.50", "MYR 1,234.00", "RM12.9",
 * "-RM 15.00", "12.50 MYR", or plain numbers like 18.5) into exact integer sen.
 *
 * Returns null if the input is empty, non-numeric, zero, negative (unless
 * allowAbsolute is true), or out of bounds.
 */
export function parseMyrAmountToSen(
  input: unknown,
  options?: ParseAmountOptions
): number | null {
  const allowAbsolute = Boolean(options?.allowAbsolute);

  if (typeof input === "number") {
    const val = allowAbsolute ? Math.abs(input) : input;
    if (!Number.isFinite(val) || val <= 0 || val > MAX_AMOUNT_MYR) {
      return null;
    }
    return Math.round(val * 100);
  }

  if (typeof input !== "string") {
    return null;
  }

  // Normalize Unicode minus/dash characters and non-breaking spaces
  let trimmed = input
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u00A0\u202F]/g, " ")
    .trim();
  if (!trimmed) {
    return null;
  }

  const isNegative = /^-/.test(trimmed) || /^\(.*\)$/.test(trimmed);
  if (isNegative) {
    if (!allowAbsolute) return null;
    trimmed = trimmed.replace(/^[-(\s]+/, "").replace(/[)\s]+$/, "");
  }

  // Strip currency codes/symbols (RM, MYR, $, etc.) and spaces/commas
  let cleaned = trimmed
    .replace(/\b(MYR|RM)\b/gi, "")
    .replace(/^(MYR|RM)/i, "")
    .replace(/(MYR|RM)$/i, "")
    .replace(/[$£€¥₹,\s]/g, "")
    .trim();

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
