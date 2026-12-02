"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { AppShell } from "./AppShell";
import { TransactionList } from "./TransactionList";
import { TransactionModal, type CategoryOption } from "./TransactionModal";
import { formatMyr } from "@/lib/money";
import type { SessionUser } from "@/lib/auth";
import type {
  DashboardSummary,
  TransactionRecord,
} from "@/lib/transactions-service";

interface HouseholdMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "member";
}

interface TransactionsClientProps {
  user: SessionUser;
  initialTransactions: TransactionRecord[];
  initialSummary: DashboardSummary;
  categories: CategoryOption[];
  members: HouseholdMember[];
}

type Period = "today" | "week" | "month" | "all";
type SourceFilter = "all" | "apple_pay" | "manual";

export function TransactionsClient({
  user,
  initialTransactions,
  initialSummary,
  categories,
  members,
}: TransactionsClientProps) {
  const searchParams = useSearchParams();

  const initialPeriodParam = searchParams.get("period");
  const initialPeriod: Period =
    initialPeriodParam === "today" ||
    initialPeriodParam === "week" ||
    initialPeriodParam === "month" ||
    initialPeriodParam === "all"
      ? initialPeriodParam
      : "month";

  const initialCategory = searchParams.get("categoryId") || "all";

  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [categoryId, setCategoryId] = useState<string>(initialCategory);
  const [source, setSource] = useState<SourceFilter>("all");
  const [userScope, setUserScope] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const fetchTransactions = useCallback(
    async (opts: {
      period: Period;
      categoryId: string;
      source: SourceFilter;
      userScope: string;
      q: string;
    }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          period: opts.period,
          source: opts.source,
          userId: opts.userScope,
        });
        if (opts.categoryId && opts.categoryId !== "all") {
          params.set("categoryId", opts.categoryId);
        }
        if (opts.q.trim()) {
          params.set("q", opts.q.trim());
        }

        const res = await fetch(`/api/transactions?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setTransactions(data.transactions);
          setSummary(data.summary);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTransactions({ period, categoryId, source, userScope, q: search });
    }, 180);
    return () => clearTimeout(timer);
  }, [period, categoryId, source, userScope, search, fetchTransactions]);

  const activeCategories = categories.filter((c) => !c.isArchived);
  const hasMultipleMembers = members.length > 1;

  return (
    <AppShell
      user={user}
      onQuickAdd={() => {
        setEditingTx(null);
        setModalOpen(true);
      }}
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Transactions</h1>
          <p className="page-subtitle">
            Tap any entry to edit its category, amount, or notes.
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary desktop-only"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} strokeWidth={2.4} />
            Log Expense
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              id="tx-search-input"
              type="search"
              className="input search-input"
              placeholder="Search merchant, card, or note..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="segmented" role="group" aria-label="Time period">
            {(
              [
                ["today", "Today"],
                ["week", "Week"],
                ["month", "Month"],
                ["all", "All"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`segmented-btn ${period === val ? "active" : ""}`}
                onClick={() => setPeriod(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Entry source">
            {(
              [
                ["all", "All"],
                ["apple_pay", "Apple Pay"],
                ["manual", "Manual"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`segmented-btn ${source === val ? "active" : ""}`}
                onClick={() => setSource(val)}
              >
                {label}
              </button>
            ))}
          </div>

          {hasMultipleMembers && (
            <select
              aria-label="Filter by member"
              className="select"
              style={{ width: "auto" }}
              value={userScope}
              onChange={(e) => setUserScope(e.target.value)}
            >
              <option value="all">All Household</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === user.id ? `${m.name} (Me)` : m.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="pill-row">
          <button
            type="button"
            className={`pill ${categoryId === "all" ? "active" : ""}`}
            onClick={() => setCategoryId("all")}
          >
            All Categories
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pill ${categoryId === cat.id ? "active" : ""}`}
              onClick={() => setCategoryId(cat.id)}
            >
              <span
                className="cat-dot"
                style={{ backgroundColor: cat.color }}
              />
              {cat.name}
            </button>
          ))}
          <button
            type="button"
            className={`pill ${categoryId === "uncategorized" ? "active" : ""}`}
            onClick={() => setCategoryId("uncategorized")}
          >
            Uncategorized
            {summary.uncategorizedCount > 0 && ` (${summary.uncategorizedCount})`}
          </button>
        </div>
      </section>

      {/* Ledger Card */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            {summary.selectedCount}{" "}
            {summary.selectedCount === 1 ? "Expense" : "Expenses"}
            {loading ? " · Updating..." : ""}
          </h2>
          <span className="tx-amount tabular">
            {formatMyr(summary.selectedTotalSen)}
          </span>
        </div>

        <TransactionList
          transactions={transactions}
          showMemberName={hasMultipleMembers}
          onSelect={(tx) => {
            setEditingTx(tx);
            setModalOpen(true);
          }}
          emptyTitle="No matching transactions"
          emptyDescription="Try widening your date filter or clearing the search bar."
        />
      </section>

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() =>
          fetchTransactions({ period, categoryId, source, userScope, q: search })
        }
        categories={categories}
        transaction={editingTx}
      />
    </AppShell>
  );
}
