"use client";

import { useState } from "react";
import {
  Archive,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from "./CategoryIcon";
import { RECOVERY_QUESTION_PRESETS } from "./LoginForm";
import type { CategoryOption } from "./TransactionModal";
import type { SessionUser } from "@/lib/auth";

export interface HouseholdMemberRow {
  id: string;
  name: string;
  email: string;
  role: "owner" | "member";
  createdAt: number;
  transactionCount: number;
}

interface SettingsClientProps {
  user: SessionUser;
  initialCategories: CategoryOption[];
  initialMembers: HouseholdMemberRow[];
  initialRecoveryQuestion: string | null;
}

export function SettingsClient({
  user,
  initialCategories,
  initialMembers,
  initialRecoveryQuestion,
}: SettingsClientProps) {
  const [categories, setCategories] =
    useState<CategoryOption[]>(initialCategories);
  const [members, setMembers] = useState<HouseholdMemberRow[]>(initialMembers);

  // New Category form
  const [catName, setCatName] = useState("");
  const [catIcon, setCatIcon] = useState<string>("tag");
  const [catColor, setCatColor] = useState<string>(CATEGORY_COLOR_SWATCHES[4]);
  const [catError, setCatError] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  // Add Household Member form
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberSuccess, setMemberSuccess] = useState<string | null>(null);
  const [savingMember, setSavingMember] = useState(false);

  // Change Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  // Phone Recovery Question form
  const [savedQuestion, setSavedQuestion] = useState<string | null>(
    initialRecoveryQuestion
  );
  const [recQuestion, setRecQuestion] = useState<string>(
    initialRecoveryQuestion || RECOVERY_QUESTION_PRESETS[0]
  );
  const [recAnswer, setRecAnswer] = useState("");
  const [recPassword, setRecPassword] = useState("");
  const [recError, setRecError] = useState<string | null>(null);
  const [recSuccess, setRecSuccess] = useState<string | null>(null);
  const [savingRec, setSavingRec] = useState(false);

  async function handleSaveRecovery(e: React.FormEvent) {
    e.preventDefault();
    setRecError(null);
    setRecSuccess(null);
    setSavingRec(true);
    try {
      const res = await fetch("/api/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: recPassword,
          recoveryQuestion: recQuestion,
          recoveryAnswer: recAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecError(data.error || "Could not save recovery question.");
      } else {
        setSavedQuestion(data.recoveryQuestion);
        setRecSuccess("Recovery question saved! You can now reset your password directly on your phone.");
        setRecAnswer("");
        setRecPassword("");
      }
    } finally {
      setSavingRec(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    setSavingPw(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwError(data.error || "Could not update password.");
      } else {
        setPwSuccess("Password updated successfully.");
        setCurrentPassword("");
        setNewPassword("");
      }
    } finally {
      setSavingPw(false);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatError(null);
    setSavingCat(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName,
          icon: catIcon,
          color: catColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCatError(data.error || "Could not add category.");
      } else {
        setCategories((prev) => [...prev, data.category]);
        setCatName("");
      }
    } finally {
      setSavingCat(false);
    }
  }

  async function toggleArchive(cat: CategoryOption) {
    const nextArchived = !Boolean(cat.isArchived);
    const res = await fetch(`/api/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: nextArchived }),
    });
    if (res.ok) {
      setCategories((prev) =>
        prev.map((c) =>
          c.id === cat.id ? { ...c, isArchived: nextArchived ? 1 : 0 } : c
        )
      );
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setMemberError(null);
    setMemberSuccess(null);
    setSavingMember(true);

    try {
      const res = await fetch("/api/household", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: memberName,
          email: memberEmail,
          password: memberPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMemberError(data.error || "Could not add member.");
      } else {
        setMembers((prev) => [...prev, data.member]);
        setMemberSuccess(
          `${data.member.name} can now sign in and create their own Apple Pay Shortcut API key.`
        );
        setMemberName("");
        setMemberEmail("");
        setMemberPassword("");
      }
    } finally {
      setSavingMember(false);
    }
  }

  return (
    <AppShell user={user}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage spending categories and household sharing · Currency locked
            to MYR (RM).
          </p>
        </div>
      </div>

      <div className="two-col-grid">
        {/* Categories Management */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Spending Categories</h2>
            <span className="card-meta">
              {categories.filter((c) => !c.isArchived).length} active
            </span>
          </div>

          <form
            onSubmit={handleAddCategory}
            className="form-stack"
            style={{
              paddingBottom: 18,
              marginBottom: 18,
              borderBottom: "1px solid var(--border-subtle)",
            }}
          >
            {catError && <p className="error-text">{catError}</p>}

            <div className="form-row">
              <div className="field">
                <label htmlFor="new-cat-name" className="field-label">
                  New Category Name
                </label>
                <input
                  id="new-cat-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Petrol, Bills, Coffee"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="new-cat-icon" className="field-label">
                  Icon
                </label>
                <select
                  id="new-cat-icon"
                  className="select"
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                >
                  {CATEGORY_ICON_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <span className="field-label">Accent Color</span>
              <div className="color-swatch-row">
                {CATEGORY_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`color-swatch ${
                      catColor === hex ? "selected" : ""
                    }`}
                    style={{ backgroundColor: hex }}
                    onClick={() => setCatColor(hex)}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <button
              id="add-category-btn"
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ alignSelf: "flex-start" }}
              disabled={savingCat}
            >
              <Plus size={15} />
              {savingCat ? "Adding..." : "Add Category"}
            </button>
          </form>

          <div>
            {categories.map((cat) => {
              const archived = Boolean(cat.isArchived);
              return (
                <div
                  key={cat.id}
                  className="list-row"
                  style={{ opacity: archived ? 0.55 : 1 }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                    <span
                      className="tx-icon-badge"
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        backgroundColor: cat.color,
                      }}
                    >
                      <CategoryIcon icon={cat.icon} size={15} />
                    </span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {cat.name}
                      </div>
                      <div className="field-hint">
                        {archived ? "Archived" : "Active in ledger & Shortcut"}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => toggleArchive(cat)}
                  >
                    {archived ? (
                      <>
                        <RotateCcw size={13} />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive size={13} />
                        Archive
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Household Sharing */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Household Members</h2>
            <Users size={16} color="var(--ink-muted)" />
          </div>

          <p className="field-hint" style={{ marginTop: 0, marginBottom: 16 }}>
            Ready for sharing whenever you want — add your wife&apos;s account
            below so she gets her own login and her own Apple Pay Shortcut key,
            while you can view personal or combined household MYR spending.
          </p>

          <div style={{ marginBottom: 20 }}>
            {members.map((m) => (
              <div key={m.id} className="list-row">
                <div className="user-chip">
                  <span className="user-avatar">
                    {m.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="user-meta">
                    <span className="user-name">
                      {m.name} {m.id === user.id ? "(You)" : ""}
                    </span>
                    <span className="user-email">
                      {m.email} · {m.transactionCount}{" "}
                      {m.transactionCount === 1 ? "expense" : "expenses"}
                    </span>
                  </div>
                </div>
                <span className="source-badge source-manual">
                  {m.role === "owner" ? "Owner" : "Member"}
                </span>
              </div>
            ))}
          </div>

          {user.role === "owner" && (
            <form
              onSubmit={handleAddMember}
              className="form-stack"
              style={{
                paddingTop: 18,
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                Add a Household Member
              </div>

              {memberError && <p className="error-text">{memberError}</p>}
              {memberSuccess && (
                <div className="banner-success" style={{ marginBottom: 0 }}>
                  <span>{memberSuccess}</span>
                </div>
              )}

              <div className="field">
                <label htmlFor="member-name" className="field-label">
                  Name
                </label>
                <input
                  id="member-name"
                  type="text"
                  className="input"
                  placeholder="e.g. Sarah"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  required
                />
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="member-email" className="field-label">
                    Email
                  </label>
                  <input
                    id="member-email"
                    type="email"
                    className="input"
                    placeholder="wife@example.com"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="member-password" className="field-label">
                    Initial Password
                  </label>
                  <input
                    id="member-password"
                    type="password"
                    className="input"
                    placeholder="Min 6 characters"
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </div>
              </div>

              <button
                id="add-member-btn"
                type="submit"
                className="btn btn-secondary"
                style={{ alignSelf: "flex-start" }}
                disabled={savingMember}
              >
                <UserPlus size={15} />
                {savingMember ? "Adding..." : "Add Member"}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Security: Phone Recovery Question + Change Password */}
      <div className="two-col-grid" style={{ marginTop: 20 }}>
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Phone Password Recovery</h2>
            <ShieldCheck size={16} color="var(--accent)" />
          </div>

          <p className="field-hint" style={{ marginTop: 0, marginBottom: 14 }}>
            {savedQuestion ? (
              <>
                Active question: <strong>{savedQuestion}</strong>. Reset your
                password anytime directly on your phone without Vercel.
              </>
            ) : (
              "Set a personal question and answer so you can reset a forgotten password directly on your phone."
            )}
          </p>

          <form onSubmit={handleSaveRecovery} className="form-stack">
            {recError && <p className="error-text">{recError}</p>}
            {recSuccess && (
              <div className="banner-success" style={{ marginBottom: 0 }}>
                <span>{recSuccess}</span>
              </div>
            )}

            <div className="field">
              <label htmlFor="settings-rec-question" className="field-label">
                Recovery Question
              </label>
              <select
                id="settings-rec-question"
                className="select"
                value={recQuestion}
                onChange={(e) => setRecQuestion(e.target.value)}
              >
                {RECOVERY_QUESTION_PRESETS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="settings-rec-answer" className="field-label">
                Recovery Answer
              </label>
              <input
                id="settings-rec-answer"
                type="text"
                className="input"
                placeholder="Type an answer you'll remember"
                value={recAnswer}
                onChange={(e) => setRecAnswer(e.target.value)}
                minLength={2}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-rec-password" className="field-label">
                Confirm Current Password
              </label>
              <input
                id="settings-rec-password"
                type="password"
                className="input"
                placeholder="Enter current password"
                value={recPassword}
                onChange={(e) => setRecPassword(e.target.value)}
                required
              />
            </div>

            <button
              id="save-recovery-btn"
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ alignSelf: "flex-start" }}
              disabled={savingRec}
            >
              {savingRec ? "Saving..." : "Save Recovery Question"}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Change Password</h2>
            <Lock size={16} color="var(--ink-muted)" />
          </div>

          <form onSubmit={handleChangePassword} className="form-stack">
            {pwError && <p className="error-text">{pwError}</p>}
            {pwSuccess && (
              <div className="banner-success" style={{ marginBottom: 0 }}>
                <span>{pwSuccess}</span>
              </div>
            )}

            <div className="field">
              <label htmlFor="current-password" className="field-label">
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                className="input"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="new-password" className="field-label">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                className="input"
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            <button
              id="change-password-btn"
              type="submit"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: "flex-start" }}
              disabled={savingPw}
            >
              {savingPw ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
