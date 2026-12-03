import crypto from "node:crypto";
import { and, asc, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { categories, transactions, users } from "@/db/schema";
import { formatMyr, parseMyrAmountToSen } from "./money";
import { matchCategory, parseTransactedAt } from "./parsers";
import { getDayRange, getMonthRange, getWeekRange } from "./timezone";

export interface TransactionRecord {
  id: string;
  userId: string;
  userName: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  amountSen: number;
  currency: string;
  merchant: string;
  cardName: string | null;
  note: string | null;
  source: "apple_pay" | "manual";
  transactedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  totalSen: number;
  count: number;
  percentage: number;
}

export interface DashboardSummary {
  todaySen: number;
  todayCount: number;
  weekSen: number;
  weekCount: number;
  monthSen: number;
  monthCount: number;
  selectedTotalSen: number;
  selectedCount: number;
  uncategorizedCount: number;
  breakdown: CategoryBreakdownItem[];
}

export interface TransactionQueryFilters {
  period?: "today" | "week" | "month" | "all";
  categoryId?: string; // UUID or "uncategorized"
  source?: "apple_pay" | "manual" | "all";
  userId?: string; // specific userId or "all"
  q?: string;
  limit?: number;
}

export async function getUserTodayTotalSen(
  userId: string,
  nowMs = Date.now()
): Promise<number> {
  await ensureDbReady();
  const { start, end } = getDayRange(nowMs);
  const rows = await db
    .select({
      total: sql<number>`COALESCE(SUM(${transactions.amountSen}), 0)`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        gte(transactions.transactedAt, start),
        lte(transactions.transactedAt, end)
      )
    );
  return Number(rows[0]?.total ?? 0);
}

export async function ingestApplePayTransaction(params: {
  userId: string;
  amount: unknown;
  merchant?: unknown;
  card?: unknown;
  category?: unknown;
  note?: unknown;
  transactedAt?: unknown;
}) {
  await ensureDbReady();

  const amountSen = parseMyrAmountToSen(params.amount, { allowAbsolute: true });
  if (amountSen === null) {
    return {
      ok: false as const,
      status: 400,
      error:
        "Missing or invalid amount. Make sure your iPhone Automation passes Amount (Shortcut Input) into Run Shortcut.",
    };
  }

  const merchantStr =
    typeof params.merchant === "string" && params.merchant.trim().length > 0
      ? params.merchant.trim().slice(0, 120)
      : "Apple Pay Purchase";

  const cardStr =
    typeof params.card === "string" && params.card.trim().length > 0
      ? params.card.trim().slice(0, 80)
      : null;

  const noteStr =
    typeof params.note === "string" && params.note.trim().length > 0
      ? params.note.trim().slice(0, 300)
      : null;

  const allCategories = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  const matched = matchCategory(params.category, allCategories);
  const transactedAt = parseTransactedAt(params.transactedAt);
  const now = Date.now();
  const id = crypto.randomUUID();

  await db.insert(transactions).values({
    id,
    userId: params.userId,
    categoryId: matched?.id ?? null,
    amountSen,
    currency: "MYR",
    merchant: merchantStr,
    cardName: cardStr,
    note: noteStr,
    source: "apple_pay",
    transactedAt,
    createdAt: now,
    updatedAt: now,
  });

  const todayTotalSen = await getUserTodayTotalSen(params.userId, now);
  const categoryLabel = matched?.name ?? "Uncategorized";
  const amountFormatted = formatMyr(amountSen);
  const todayTotalFormatted = formatMyr(todayTotalSen);

  return {
    ok: true as const,
    transaction: {
      id,
      amountSen,
      amountFormatted,
      currency: "MYR",
      merchant: merchantStr,
      cardName: cardStr,
      note: noteStr,
      categoryId: matched?.id ?? null,
      categoryName: categoryLabel,
      source: "apple_pay" as const,
      transactedAt,
    },
    todayTotalSen,
    todayTotalFormatted,
    notification: `Logged ${amountFormatted} at ${merchantStr} (${categoryLabel}) · Today: ${todayTotalFormatted}`,
  };
}

export async function listCategories(includeArchived = false) {
  await ensureDbReady();
  if (includeArchived) {
    return db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }
  return db
    .select()
    .from(categories)
    .where(eq(categories.isArchived, 0))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function listHouseholdMembers() {
  await ensureDbReady();
  const memberRows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.createdAt));

  return memberRows;
}

export async function queryTransactionsAndSummary(
  filters: TransactionQueryFilters = {},
  nowMs = Date.now()
): Promise<{
  transactions: TransactionRecord[];
  summary: DashboardSummary;
}> {
  await ensureDbReady();

  const dayRange = getDayRange(nowMs);
  const weekRange = getWeekRange(nowMs);
  const monthRange = getMonthRange(nowMs);

  const userScopeCondition =
    filters.userId && filters.userId !== "all"
      ? eq(transactions.userId, filters.userId)
      : undefined;

  // Compute top-level Today / Week / Month / Uncategorized aggregates for user scope
  const summaryRows = await db
    .select({
      todaySen: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${dayRange.start} AND ${transactions.transactedAt} <= ${dayRange.end} THEN ${transactions.amountSen} ELSE 0 END), 0)`,
      todayCount: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${dayRange.start} AND ${transactions.transactedAt} <= ${dayRange.end} THEN 1 ELSE 0 END), 0)`,
      weekSen: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${weekRange.start} AND ${transactions.transactedAt} <= ${weekRange.end} THEN ${transactions.amountSen} ELSE 0 END), 0)`,
      weekCount: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${weekRange.start} AND ${transactions.transactedAt} <= ${weekRange.end} THEN 1 ELSE 0 END), 0)`,
      monthSen: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${monthRange.start} AND ${transactions.transactedAt} <= ${monthRange.end} THEN ${transactions.amountSen} ELSE 0 END), 0)`,
      monthCount: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.transactedAt} >= ${monthRange.start} AND ${transactions.transactedAt} <= ${monthRange.end} THEN 1 ELSE 0 END), 0)`,
      uncategorizedCount: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.categoryId} IS NULL THEN 1 ELSE 0 END), 0)`,
    })
    .from(transactions)
    .where(userScopeCondition);

  const agg = summaryRows[0];

  // Build conditions for the selected view/filter
  const conditions = [];
  if (userScopeCondition) {
    conditions.push(userScopeCondition);
  }

  const period = filters.period ?? "month";
  if (period === "today") {
    conditions.push(
      gte(transactions.transactedAt, dayRange.start),
      lte(transactions.transactedAt, dayRange.end)
    );
  } else if (period === "week") {
    conditions.push(
      gte(transactions.transactedAt, weekRange.start),
      lte(transactions.transactedAt, weekRange.end)
    );
  } else if (period === "month") {
    conditions.push(
      gte(transactions.transactedAt, monthRange.start),
      lte(transactions.transactedAt, monthRange.end)
    );
  }

  if (filters.categoryId === "uncategorized") {
    conditions.push(isNull(transactions.categoryId));
  } else if (filters.categoryId && filters.categoryId !== "all") {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }

  if (filters.source && filters.source !== "all") {
    conditions.push(eq(transactions.source, filters.source));
  }

  const queryTerm = filters.q?.trim();
  if (queryTerm) {
    const likePattern = `%${queryTerm.toLowerCase()}%`;
    conditions.push(
      or(
        sql`LOWER(${transactions.merchant}) LIKE ${likePattern}`,
        sql`LOWER(COALESCE(${transactions.note}, '')) LIKE ${likePattern}`,
        sql`LOWER(COALESCE(${transactions.cardName}, '')) LIKE ${likePattern}`
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: transactions.id,
      userId: transactions.userId,
      userName: users.name,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
      amountSen: transactions.amountSen,
      currency: transactions.currency,
      merchant: transactions.merchant,
      cardName: transactions.cardName,
      note: transactions.note,
      source: transactions.source,
      transactedAt: transactions.transactedAt,
      createdAt: transactions.createdAt,
      updatedAt: transactions.updatedAt,
    })
    .from(transactions)
    .innerJoin(users, eq(transactions.userId, users.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(whereClause)
    .orderBy(desc(transactions.transactedAt), desc(transactions.createdAt))
    .limit(filters.limit ?? 250);

  let selectedTotalSen = 0;
  const breakdownMap = new Map<string, CategoryBreakdownItem>();

  for (const row of rows) {
    selectedTotalSen += row.amountSen;
    const key = row.categoryId ?? "__uncategorized__";
    const existing = breakdownMap.get(key);
    if (existing) {
      existing.totalSen += row.amountSen;
      existing.count += 1;
    } else {
      breakdownMap.set(key, {
        categoryId: row.categoryId,
        categoryName: row.categoryName ?? "Uncategorized",
        categoryIcon: row.categoryIcon ?? "help-circle",
        categoryColor: row.categoryColor ?? "#B45309",
        totalSen: row.amountSen,
        count: 1,
        percentage: 0,
      });
    }
  }

  const breakdown = Array.from(breakdownMap.values())
    .map((item) => ({
      ...item,
      percentage:
        selectedTotalSen > 0
          ? Math.round((item.totalSen / selectedTotalSen) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalSen - a.totalSen);

  return {
    transactions: rows,
    summary: {
      todaySen: Number(agg?.todaySen ?? 0),
      todayCount: Number(agg?.todayCount ?? 0),
      weekSen: Number(agg?.weekSen ?? 0),
      weekCount: Number(agg?.weekCount ?? 0),
      monthSen: Number(agg?.monthSen ?? 0),
      monthCount: Number(agg?.monthCount ?? 0),
      selectedTotalSen,
      selectedCount: rows.length,
      uncategorizedCount: Number(agg?.uncategorizedCount ?? 0),
      breakdown,
    },
  };
}
