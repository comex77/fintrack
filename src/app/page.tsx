import { Suspense } from "react";
import { requirePageAuth } from "@/lib/require-page-auth";
import {
  listCategories,
  listHouseholdMembers,
  queryTransactionsAndSummary,
} from "@/lib/transactions-service";
import { APP_TIMEZONE } from "@/lib/timezone";
import { OverviewClient } from "@/components/OverviewClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requirePageAuth();

  const [{ transactions, summary }, categories, members] = await Promise.all([
    queryTransactionsAndSummary({ period: "today" }),
    listCategories(true),
    listHouseholdMembers(),
  ]);

  const todayLabel = new Intl.DateTimeFormat("en-MY", {
    timeZone: APP_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <Suspense fallback={null}>
      <OverviewClient
        user={user}
        initialTransactions={transactions}
        initialSummary={summary}
        categories={categories}
        members={members}
        todayLabel={todayLabel}
      />
    </Suspense>
  );
}
