import { Suspense } from "react";
import { requirePageAuth } from "@/lib/require-page-auth";
import {
  listCategories,
  listHouseholdMembers,
  queryTransactionsAndSummary,
} from "@/lib/transactions-service";
import { TransactionsClient } from "@/components/TransactionsClient";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const user = await requirePageAuth();

  const [{ transactions, summary }, categories, members] = await Promise.all([
    queryTransactionsAndSummary({ period: "month" }),
    listCategories(true),
    listHouseholdMembers(),
  ]);

  return (
    <Suspense fallback={null}>
      <TransactionsClient
        user={user}
        initialTransactions={transactions}
        initialSummary={summary}
        categories={categories}
        members={members}
      />
    </Suspense>
  );
}
