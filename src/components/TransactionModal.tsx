"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { CategoryIcon } from "./CategoryIcon";
import { senToDecimalString } from "@/lib/money";
import {
  formatDateTimeInput,
  parseLocalDateTimeInput,
} from "@/lib/timezone";
import type { TransactionRecord } from "@/lib/transactions-service";

export interface CategoryOption {
  id: string;
  name: string;
  icon: string;
  color: string;
  isArchived: number;
}

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: CategoryOption[];
  transaction?: TransactionRecord | null;
}

export function TransactionModal(props: TransactionModalProps) {
  if (!props.open) return null;
  return (
    <TransactionModalInner
      key={props.transaction?.id ?? "new"}
      onClose={props.onClose}
      onSaved={props.onSaved}
      categories={props.categories}
      transaction={props.transaction}
    />
  );
}

function TransactionModalInner({
  onClose,
  onSaved,
  categories,
  transaction,
}: Omit<TransactionModalProps, "open">) {
  const isEditing = Boolean(transaction);
  const activeCategories = categories.filter((c) => !c.isArchived);

  const [amount, setAmount] = useState(() =>
    transaction ? senToDecimalString(transaction.amountSen) : ""
  );
  const [merchant, setMerchant] = useState(() => transaction?.merchant ?? "");
  const [categoryId, setCategoryId] = useState<string>(
    () => transaction?.categoryId ?? activeCategories[0]?.id ?? ""
  );
  const [cardName, setCardName] = useState(() => transaction?.cardName ?? "");
  const [note, setNote] = useState(() => transaction?.note ?? "");
  const [dateTime, setDateTime] = useState(() =>
    formatDateTimeInput(transaction?.transactedAt ?? Date.now())
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const parsedTime = dateTime
        ? parseLocalDateTimeInput(dateTime) ?? Date.now()
        : Date.now();

      const payload = {
        amount,
        merchant,
        categoryId: categoryId || null,
        cardName: cardName || null,
        note: note || null,
        transactedAt: parsedTime,
        source: transaction?.source ?? "manual",
      };

      const res = await fetch(
        isEditing ? `/api/transactions/${transaction!.id}` : "/api/transactions",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save transaction.");
        setSaving(false);
        return;
      }

      onSaved();
      onClose();
    } catch {
      setError("Network error while saving transaction.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!transaction) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not delete transaction.");
        setDeleting(false);
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network error while deleting transaction.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="tx-modal-title" className="modal-title">
            {isEditing ? "Edit Expense" : "Log Manual Expense"}
          </h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {error && <p className="error-text">{error}</p>}

          <div className="field">
            <label htmlFor="tx-amount" className="field-label">
              Amount (MYR)
            </label>
            <div className="amount-input-wrap">
              <span className="amount-prefix">RM</span>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                className="amount-input tabular"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="tx-merchant" className="field-label">
              Merchant / Description
            </label>
            <input
              id="tx-merchant"
              type="text"
              className="input"
              placeholder="e.g. Jaya Grocer, Zus Coffee, Mamak"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <span className="field-label">Category</span>
            <div className="category-chip-grid">
              {activeCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`category-chip ${selected ? "selected" : ""}`}
                    onClick={() => setCategoryId(cat.id)}
                  >
                    <span
                      className="cat-dot"
                      style={{ backgroundColor: cat.color }}
                    />
                    <CategoryIcon icon={cat.icon} size={15} />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="tx-datetime" className="field-label">
                Date & Time (MYT)
              </label>
              <input
                id="tx-datetime"
                type="datetime-local"
                className="input"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="tx-card" className="field-label">
                Card / Method
              </label>
              <input
                id="tx-card"
                type="text"
                className="input"
                placeholder="e.g. Cash, Maybank Visa"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="tx-note" className="field-label">
              Note (optional)
            </label>
            <input
              id="tx-note"
              type="text"
              className="input"
              placeholder="Add any extra context..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            {isEditing ? (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleDelete}
                disabled={deleting || saving}
              >
                <Trash2 size={15} />
                {deleting ? "Deleting..." : "Delete"}
              </button>
            ) : (
              <span />
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                id="tx-submit-btn"
                type="submit"
                className="btn btn-primary"
                disabled={saving || deleting}
              >
                {saving
                  ? "Saving..."
                  : isEditing
                  ? "Save Changes"
                  : "Add Expense"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
