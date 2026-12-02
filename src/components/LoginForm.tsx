"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  CreditCard,
} from "lucide-react";

interface LoginFormProps {
  initialized: boolean;
  initialMode?: "login" | "setup";
  isEphemeralOnVercel?: boolean;
}

export function LoginForm({
  initialized,
  initialMode = "login",
  isEphemeralOnVercel = false,
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "setup" | "reset">(initialMode);

  // Shared & mode-specific form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoverySecret, setRecoverySecret] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleSetup(e: React.FormEvent) {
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
        setLoading(false);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, recoverySecret, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function copyKey() {
    if (!createdKey) return;
    await navigator.clipboard.writeText(createdKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // Post-setup API key reveal screen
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
            Others. Save your Apple Pay Shortcut key below:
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
          This key is shown once for security. You can also download the
          pre-built Apple Shortcut anytime from the Apple Pay Setup page.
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
            Open Apple Pay Setup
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

  // Password Reset screen
  if (mode === "reset") {
    return (
      <div className="auth-card">
        <div className="auth-header">
          <span className="brand-mark">
            <CreditCard size={18} strokeWidth={2.2} />
          </span>
          <h1 className="auth-title">Reset password</h1>
          <p className="auth-sub">
            Paste your <strong>SESSION_SECRET</strong> from Vercel → Settings →
            Environment Variables to set a new password.
          </p>
        </div>

        <form onSubmit={handleReset} className="form-stack">
          {error && <p className="error-text">{error}</p>}

          <div className="field">
            <label htmlFor="reset-email" className="field-label">
              Account Email
            </label>
            <input
              id="reset-email"
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="reset-secret" className="field-label">
              Recovery Secret (Vercel SESSION_SECRET)
            </label>
            <input
              id="reset-secret"
              type="password"
              className="input mono"
              placeholder="Paste SESSION_SECRET"
              value={recoverySecret}
              onChange={(e) => setRecoverySecret(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="reset-new-password" className="field-label">
              New Password
            </label>
            <input
              id="reset-new-password"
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
            id="reset-submit-btn"
            type="submit"
            className="btn btn-primary btn-full"
            disabled={loading}
            style={{ marginTop: 4 }}
          >
            {loading ? "Resetting..." : "Reset Password & Sign In"}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            <ArrowLeft size={15} />
            Back to Sign In
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <div className="auth-header">
        <span className="brand-mark">
          <CreditCard size={18} strokeWidth={2.2} />
        </span>
        <h1 className="auth-title">
          {mode === "login" ? "Sign in to FinTrack" : "First-time setup"}
        </h1>
        <p className="auth-sub">
          {mode === "login"
            ? "Access your daily MYR spending ledger."
            : "Create your owner account. You can add your wife later in Settings."}
        </p>
      </div>

      {/* Mode Switcher: Existing User vs First-Time User */}
      <div
        className="segmented"
        role="tablist"
        aria-label="Account mode"
        style={{ width: "100%", marginBottom: 18 }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={`segmented-btn ${mode === "login" ? "active" : ""}`}
          style={{ flex: 1 }}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
        >
          Existing User
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "setup"}
          className={`segmented-btn ${mode === "setup" ? "active" : ""}`}
          style={{ flex: 1 }}
          onClick={() => {
            setMode("setup");
            setError(null);
          }}
        >
          First-Time Setup
        </button>
      </div>

      {/* Diagnostic warning if deployed on Vercel without Turso connected */}
      {isEphemeralOnVercel && (
        <div
          className="banner-warning"
          role="alert"
          style={{ alignItems: "flex-start", marginBottom: 16 }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Turso Cloud DB not connected yet.</strong> Connect Turso in{" "}
            <strong>Vercel → Storage</strong> (so{" "}
            <code>TURSO_DATABASE_URL</code> is set) and{" "}
            <strong>Redeploy</strong>, otherwise accounts and expenses reset
            between cold starts.
          </div>
        </div>
      )}

      {mode === "login" ? (
        <form onSubmit={handleLogin} className="form-stack">
          {!initialized && !isEphemeralOnVercel && (
            <div className="banner-warning" style={{ marginBottom: 0 }}>
              <span>
                No account created yet — switch to{" "}
                <strong>First-Time Setup</strong> above to get started.
              </span>
            </div>
          )}

          {error && <p className="error-text">{error}</p>}

          <div className="field">
            <label htmlFor="login-email" className="field-label">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            className="btn btn-primary btn-full"
            disabled={loading}
            style={{ marginTop: 4 }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-full btn-sm"
            onClick={() => {
              setMode("reset");
              setError(null);
            }}
          >
            Forgot password?
          </button>
        </form>
      ) : initialized ? (
        <div className="form-stack">
          <div className="banner-warning" style={{ marginBottom: 0 }}>
            <span>
              An account is already set up for this ledger. Sign in under{" "}
              <strong>Existing User</strong> (or add household members inside{" "}
              <strong>Settings</strong> once signed in).
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Switch to Existing User Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSetup} className="form-stack">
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
      )}
    </div>
  );
}
