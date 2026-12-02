export interface MatchableCategory {
  id: string;
  name: string;
  isArchived?: number | boolean;
}

/**
 * Strips emojis, decorative symbols, and extra whitespace from a category label
 * (e.g. "🛒 Grocery" -> "grocery", " Personal  Spending " -> "personal spending").
 */
export function normalizeCategoryLabel(input: unknown): string | null {
  if (typeof input !== "string") return null;

  const cleaned = input
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D]/gu, " ")
    .replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Matches a raw category label from Apple Shortcuts or user input against
 * existing categories with forgiving case-insensitive and plural/prefix matching.
 */
export function matchCategory<T extends MatchableCategory>(
  input: unknown,
  categories: T[]
): T | null {
  const normalized = normalizeCategoryLabel(input);
  if (!normalized || normalized === "uncategorized" || normalized === "none") {
    return null;
  }

  const active = categories.filter((c) => !c.isArchived);
  const pool = active.length > 0 ? active : categories;

  // 1. Exact normalized match
  for (const cat of pool) {
    if (normalizeCategoryLabel(cat.name) === normalized) {
      return cat;
    }
  }

  // 2. Simple plural/singular match (e.g. "groceries" -> "grocery", "other" -> "others")
  const singularize = (s: string) =>
    s.endsWith("ies") ? `${s.slice(0, -3)}y` : s.endsWith("s") ? s.slice(0, -1) : s;

  const normSingular = singularize(normalized);
  for (const cat of pool) {
    const catNorm = normalizeCategoryLabel(cat.name) ?? "";
    if (singularize(catNorm) === normSingular) {
      return cat;
    }
  }

  // 3. Starts-with or contains match (e.g. "personal" -> "Personal Spending")
  for (const cat of pool) {
    const catNorm = normalizeCategoryLabel(cat.name) ?? "";
    if (catNorm.startsWith(normalized) || normalized.startsWith(catNorm)) {
      return cat;
    }
  }

  return null;
}

/**
 * Parses an optional timestamp from Apple Shortcuts or web clients into epoch ms.
 * Falls back to nowMs if missing or invalid.
 */
export function parseTransactedAt(input: unknown, nowMs = Date.now()): number {
  if (input === null || input === undefined || input === "") {
    return nowMs;
  }

  if (typeof input === "number" && Number.isFinite(input)) {
    // Treat 10-digit numbers as Unix seconds, 13-digit as milliseconds
    if (input > 1_000_000_000 && input < 10_000_000_000) {
      return Math.round(input * 1000);
    }
    if (input >= 10_000_000_000) {
      return Math.round(input);
    }
    return nowMs;
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return nowMs;

    if (/^\d{10,13}$/.test(trimmed)) {
      return parseTransactedAt(Number(trimmed), nowMs);
    }

    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }

  return nowMs;
}
