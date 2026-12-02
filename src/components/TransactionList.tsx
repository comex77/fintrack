"use client";

import { Nfc, ReceiptText } from "lucide-react";
import { CategoryIcon } from "./CategoryIcon";
import { formatMyr } from "@/lib/money";
import {
  formatDateKey,
  formatDayHeading,
  formatTimeShort,
} from "@/lib/timezone";
import type { TransactionRecord } from "@/lib/transactions-service";

interface TransactionListProps {
  transactions: TransactionRecord[];
  showMemberName?: boolean;
  onSelect: (tx: TransactionRecord) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

export function TransactionList({
  transactions,
  showMemberName = false,
  onSelect,
  emptyTitle = "No expenses logged yet",
  emptyDescription = "Tap your card with Apple Pay or log a manual expense to see your MYR spending here.",
  emptyAction,
}: TransactionListProps) {
  if (transactions.length === 0) {
    return (
      <div className="empty-state">
        <ReceiptText size={28} strokeWidth={1.6} />
        <p className="empty-title">{emptyTitle}</p>
        <p className="empty-desc">{emptyDescription}</p>
        {emptyAction}
      </div>
    );
  }

  // Group by MYT date key
  const groups: {
    dateKey: string;
    totalSen: number;
    items: TransactionRecord[];
  }[] = [];

  const groupMap = new Map<string, (typeof groups)[number]>();
  for (const tx of transactions) {
    const key = formatDateKey(tx.transactedAt);
    let group = groupMap.get(key);
    if (!group) {
      group = { dateKey: key, totalSen: 0, items: [] };
      groupMap.set(key, group);
      groups.push(group);
    }
    group.totalSen += tx.amountSen;
    group.items.push(tx);
  }

  return (
    <div>
      {groups.map((group) => (
        <div key={group.dateKey} className="day-group">
          <div className="day-group-header">
            <span className="day-label">{formatDayHeading(group.dateKey)}</span>
            <span className="day-total tabular">
              {formatMyr(group.totalSen)}
            </span>
          </div>

          {group.items.map((tx) => {
            const bgColor = tx.categoryColor || "#B45309";
            return (
              <button
                key={tx.id}
                type="button"
                className="tx-row"
                onClick={() => onSelect(tx)}
              >
                <div className="tx-left">
                  <span
                    className="tx-icon-badge"
                    style={{ backgroundColor: bgColor }}
                  >
                    <CategoryIcon
                      icon={tx.categoryIcon || "help-circle"}
                      size={17}
                    />
                  </span>

                  <div className="tx-info">
                    <span className="tx-merchant">{tx.merchant}</span>
                    <span className="tx-meta">
                      {tx.categoryName ? (
                        <span>{tx.categoryName}</span>
                      ) : (
                        <span className="tag-uncategorized">Uncategorized</span>
                      )}
                      <span>·</span>
                      <span>{formatTimeShort(tx.transactedAt)}</span>
                      {tx.cardName && (
                        <>
                          <span>·</span>
                          <span>{tx.cardName}</span>
                        </>
                      )}
                      {showMemberName && (
                        <>
                          <span>·</span>
                          <span>{tx.userName}</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div className="tx-right">
                  <span className="tx-amount tabular">
                    {formatMyr(tx.amountSen)}
                  </span>
                  {tx.source === "apple_pay" ? (
                    <span className="source-badge source-apple-pay">
                      <Nfc size={11} />
                      Apple Pay
                    </span>
                  ) : (
                    <span className="source-badge source-manual">Manual</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
