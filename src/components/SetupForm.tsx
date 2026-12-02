"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, CreditCard } from "lucide-react";

export function SetupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account.");
        setLoading(false);
        return;
      }

      if (data.initialApiKey?.rawKey) {
        setCreatedKey(data.initialApiKey.rawKey);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copyKey() {
    if (!createdKey) return;
    await navigator.clipboard.writeText(createdKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (createdKey) {
    return (
      <div className="auth-card">
        <div className="auth-header">
          <span className="brand-mark">
            <CreditCard size={18} strokeWidth={2.2} />
          </span>
          <h1 className="auth-title">You&apos;re all set</h1>
          <p className="auth-sub">
            Your MYR ledger is ready with Grocery, Food, Personal Spending, and
            Others. Save your iPhone Apple Pay Shortcut key below:
          </p>
        </div>

        <div className="token-reveal-box">
          <span className="token-value">{createdKey}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={copyKey}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <p className="field-hint" style={{ marginTop: 10, marginBottom: 22 }}>
          This key is shown once for security. You can always generate a new key
          anytime on the Apple Pay Setup page.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => {
              router.push("/setup-apple-pay");
              router.refresh();
            }}
          >
            Open Apple Pay Setup Guide
            <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={() => {
              router.push("/");
              router.refresh();
            }}
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-header">
        <span className="brand-mark">
          <CreditCard size={18} strokeWidth={2.2} />
        </span>
        <h1 className="auth-title">Set up FinTrack</h1>
        <p className="auth-sub">
          Create your personal MYR spending ledger. You can invite your wife
          anytime later from Settings.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="form-stack">
        {error && <p className="error-text">{error}</p>}

        <div className="field">
          <label htmlFor="setup-name" className="field-label">
            Your Name
          </label>
          <input
            id="setup-name"
            type="text"
            className="input"
            placeholder="e.g. Amir"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor="setup-email" className="field-label">
            Email Address
          </label>
          <input
            id="setup-email"
            type="email"
            className="input"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="setup-password" className="field-label">
            Password
          </label>
          <input
            id="setup-password"
            type="password"
            className="input"
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </div>

        <button
          id="setup-submit-btn"
          type="submit"
          className="btn btn-primary btn-full"
          disabled={loading}
          style={{ marginTop: 4 }}
        >
          {loading ? "Creating ledger..." : "Create Account & API Key"}
        </button>
      </form>
    </div>
  );
}
