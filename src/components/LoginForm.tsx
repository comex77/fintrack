"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CreditCard } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "reset">("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoverySecret, setRecoverySecret] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-sub">Sign in to your FinTrack MYR spending ledger.</p>
      </div>

      <form onSubmit={handleLogin} className="form-stack">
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
    </div>
  );
}
