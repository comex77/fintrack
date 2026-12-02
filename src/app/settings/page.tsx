import { asc, eq, sql } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { transactions, users } from "@/db/schema";
import { requirePageAuth } from "@/lib/require-page-auth";
import { listCategories } from "@/lib/transactions-service";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePageAuth();
  await ensureDbReady();

  const [categories, memberRows, meRow] = await Promise.all([
    listCategories(true),
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
        transactionCount: sql<number>`COUNT(${transactions.id})`,
      })
      .from(users)
      .leftJoin(transactions, eq(users.id, transactions.userId))
      .groupBy(users.id)
      .orderBy(asc(users.createdAt)),
    db
      .select({
        recoveryQuestion: users.recoveryQuestion,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1),
  ]);

  const members = memberRows.map((m) => ({
    ...m,
    transactionCount: Number(m.transactionCount ?? 0),
  }));

  return (
    <SettingsClient
      user={user}
      initialCategories={categories}
      initialMembers={members}
      initialRecoveryQuestion={meRow[0]?.recoveryQuestion ?? null}
    />
  );
}
