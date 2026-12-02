"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Plus,
  Smartphone,
} from "lucide-react";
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

interface OverviewClientProps {
  user: SessionUser;
  initialTransactions: TransactionRecord[];
  initialSummary: DashboardSummary;
  categories: CategoryOption[];
  members: HouseholdMember[];
  todayLabel: string;
}

type Period = "today" | "week" | "month";

export function OverviewClient({
  user,
  initialTransactions,
  initialSummary,
  categories,
  members,
  todayLabel,
}: OverviewClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [period, setPeriod] = useState<Period>("today");
  const [userScope, setUserScope] = useState<string>("all");
  const [transactions, setTransactions] =
    useState<TransactionRecord[]>(initialTransactions);
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(
    () => searchParams.get("add") === "1"
  );
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const fetchOverview = useCallback(
    async (nextPeriod: Period, nextScope: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          period: nextPeriod,
          userId: nextScope,
        });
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
    if (searchParams.get("add") === "1") {
      router.replace("/");
    }
  }, [searchParams, router]);

  function handlePeriodChange(next: Period) {
    setPeriod(next);
    fetchOverview(next, userScope);
  }

  function handleScopeChange(next: string) {
    setUserScope(next);
    fetchOverview(period, next);
  }

  function openNewModal() {
    setEditingTx(null);
    setModalOpen(true);
  }

  function openEditModal(tx: TransactionRecord) {
    setEditingTx(tx);
    setModalOpen(true);
  }

  const periodTitle =
    period === "today"
      ? "Today"
      : period === "week"
      ? "This Week"
      : "This Month";

  const hasMultipleMembers = members.length > 1;
  const hasApplePayTx = transactions.some((t) => t.source === "apple_pay");

  return (
    <AppShell user={user} onQuickAdd={openNewModal}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Daily Spending</h1>
          <p className="page-subtitle">{todayLabel} · Currency: MYR (RM)</p>
        </div>

        <div className="header-actions">
          {hasMultipleMembers && (
            <div className="segmented" role="group" aria-label="Household filter">
              <button
                type="button"
                className={`segmented-btn ${userScope === "all" ? "active" : ""}`}
                onClick={() => handleScopeChange("all")}
              >
                Household
              </button>
              <button
                type="button"
                className={`segmented-btn ${userScope === user.id ? "active" : ""}`}
                onClick={() => handleScopeChange(user.id)}
              >
                Just Me
              </button>
            </div>
          )}

          <button
            id="overview-add-expense-btn"
            type="button"
            className="btn btn-primary desktop-only"
            onClick={openNewModal}
          >
            <Plus size={16} strokeWidth={2.4} />
            Log Expense
          </button>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <section className="kpi-grid" aria-label="Spending totals">
        <button
          type="button"
          className={`kpi-card ${period === "today" ? "active" : ""}`}
          onClick={() => handlePeriodChange("today")}
        >
          <div>
            <div className="kpi-label">Today</div>
            <div className="kpi-value tabular">
              {formatMyr(summary.todaySen)}
            </div>
          </div>
          <div className="kpi-foot">
            {summary.todayCount}{" "}
            {summary.todayCount === 1 ? "expense" : "expenses"}
          </div>
        </button>

        <button
          type="button"
          className={`kpi-card ${period === "week" ? "active" : ""}`}
          onClick={() => handlePeriodChange("week")}
        >
          <div>
            <div className="kpi-label">This Week</div>
            <div className="kpi-value tabular">
              {formatMyr(summary.weekSen)}
            </div>
          </div>
          <div className="kpi-foot">
            {summary.weekCount}{" "}
            {summary.weekCount === 1 ? "expense" : "expenses"}
          </div>
        </button>

        <button
          type="button"
          className={`kpi-card ${period === "month" ? "active" : ""}`}
          onClick={() => handlePeriodChange("month")}
        >
          <div>
            <div className="kpi-label">This Month</div>
            <div className="kpi-value tabular">
              {formatMyr(summary.monthSen)}
            </div>
          </div>
          <div className="kpi-foot">
            {summary.monthCount}{" "}
            {summary.monthCount === 1 ? "expense" : "expenses"}
          </div>
        </button>
      </section>

      {/* Uncategorized Alert Banner */}
      {summary.uncategorizedCount > 0 && (
        <div className="banner-warning" role="status">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AlertCircle size={18} />
            <span>
              You have{" "}
              <strong>
                {summary.uncategorizedCount} uncategorized{" "}
                {summary.uncategorizedCount === 1 ? "expense" : "expenses"}
              </strong>{" "}
              waiting for a category tag.
            </span>
          </div>
          <Link
            href="/transactions?categoryId=uncategorized"
            className="btn btn-secondary btn-sm"
          >
            Tag now
          </Link>
        </div>
      )}

      {/* Main Overview Grid */}
      <div className="overview-grid">
        {/* Category Breakdown */}
        <section className="card" aria-label="Category breakdown">
          <div className="card-header">
            <h2 className="card-title">{periodTitle} by Category</h2>
            <span className="card-meta tabular">
              {formatMyr(summary.selectedTotalSen)}
            </span>
          </div>

          {summary.breakdown.length === 0 ? (
            <div className="empty-state" style={{ padding: "24px 12px" }}>
              <p className="empty-title">No spending for {periodTitle.toLowerCase()}</p>
              <p className="empty-desc" style={{ marginBottom: 0 }}>
                Category totals appear here as soon as you tap Apple Pay or add
                an expense.
              </p>
            </div>
          ) : (
            <div className="breakdown-list">
              {summary.breakdown.map((item) => (
                <button
                  key={item.categoryId ?? "uncategorized"}
                  type="button"
                  className="breakdown-row"
                  onClick={() =>
                    router.push(
                      `/transactions?period=${period}&categoryId=${
                        item.categoryId ?? "uncategorized"
                      }`
                    )
                  }
                >
                  <div className="breakdown-top">
                    <span className="breakdown-name">
                      <span
                        className="cat-dot"
                        style={{ backgroundColor: item.categoryColor }}
                      />
                      <span>{item.categoryName}</span>
                    </span>
                    <span className="breakdown-amount tabular">
                      <span className="breakdown-rm">
                        {formatMyr(item.totalSen)}
                      </span>
                      <span className="breakdown-pct">{item.percentage}%</span>
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.max(item.percentage, 3)}%`,
                        backgroundColor: item.categoryColor,
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}

          {!hasApplePayTx && (
            <div
              style={{
                marginTop: 22,
                paddingTop: 16,
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Smartphone size={18} color="var(--accent)" />
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>Connect Apple Pay</div>
                  <div style={{ color: "var(--ink-muted)", fontSize: 12 }}>
                    Auto-push taps via iOS Shortcuts
                  </div>
                </div>
              </div>
              <Link
                href="/setup-apple-pay"
                className="btn btn-secondary btn-sm"
              >
                Set up
                <ArrowUpRight size={14} />
              </Link>
            </div>
          )}
        </section>

        {/* Recent Activity Ledger */}
        <section className="card" aria-label="Recent transactions">
          <div className="card-header">
            <h2 className="card-title">
              {periodTitle} Activity {loading ? "· Updating..." : ""}
            </h2>
            <Link
              href={`/transactions?period=${period}`}
              className="btn btn-ghost btn-sm"
            >
              View all
              <ArrowUpRight size={14} />
            </Link>
          </div>

          <TransactionList
            transactions={transactions.slice(0, 25)}
            showMemberName={hasMultipleMembers}
            onSelect={openEditModal}
            emptyTitle={`Nothing logged for ${periodTitle.toLowerCase()}`}
            emptyDescription="Tap your card with Apple Pay or add a manual expense to start tracking."
            emptyAction={
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={openNewModal}
                >
                  <Plus size={15} />
                  Log Expense
                </button>
                <Link
                  href="/setup-apple-pay"
                  className="btn btn-secondary btn-sm"
                >
                  <Smartphone size={15} />
                  Test Apple Pay Tap
                </Link>
              </div>
            }
          />
        </section>
      </div>

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => fetchOverview(period, userScope)}
        categories={categories}
        transaction={editingTx}
      />
    </AppShell>
  );
}
