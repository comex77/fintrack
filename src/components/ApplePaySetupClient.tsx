"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Nfc,
  Plus,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { CategoryIcon } from "./CategoryIcon";
import type { CategoryOption } from "./TransactionModal";
import type { SessionUser } from "@/lib/auth";
import { formatDateKey, formatTimeShort } from "@/lib/timezone";

export interface ApiKeySummary {
  id: string;
  label: string;
  keyPrefix: string;
  lastUsedAt: number | null;
  createdAt: number;
}

interface ApplePaySetupClientProps {
  user: SessionUser;
  initialKeys: ApiKeySummary[];
  categories: CategoryOption[];
}

const subscribeNoop = () => () => {};
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "https://your-fintrack-app.vercel.app";

export function ApplePaySetupClient({
  user,
  initialKeys,
  categories,
}: ApplePaySetupClientProps) {
  const activeCategories = categories.filter((c) => !c.isArchived);

  const [keys, setKeys] = useState<ApiKeySummary[]>(initialKeys);
  const [newLabel, setNewLabel] = useState("My iPhone Apple Pay");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const origin = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin
  );

  // Simulator state
  const [simMerchant, setSimMerchant] = useState("Jaya Grocer");
  const [simAmount, setSimAmount] = useState("RM 34.80");
  const [simCard, setSimCard] = useState("Maybank Visa");
  const [simCategory, setSimCategory] = useState(
    activeCategories[0]?.name ?? "Grocery"
  );
  const [simulating, setSimulating] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simNotification, setSimNotification] = useState<string | null>(null);

  const webhookUrl = `${origin}/api/v1/transactions/apple-pay`;

  async function copyText(id: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(id);
    setTimeout(() => setCopiedField(null), 1800);
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setCreatingKey(true);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newLabel || "iPhone Apple Pay" }),
      });
      const data = await res.json();
      if (res.ok && data.apiKey) {
        setRevealedKey(data.apiKey.rawKey);
        setKeys((prev) => [
          {
            id: data.apiKey.id,
            label: data.apiKey.label,
            keyPrefix: data.apiKey.keyPrefix,
            lastUsedAt: null,
            createdAt: data.apiKey.createdAt,
          },
          ...prev,
        ]);
        setNewLabel("");
      }
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleRevokeKey(id: string) {
    const res = await fetch(`/api/api-keys/${id}`, { method: "DELETE" });
    if (res.ok) {
      setKeys((prev) => prev.filter((k) => k.id !== id));
    }
  }

  async function handleSimulateTap(e: React.FormEvent) {
    e.preventDefault();
    setSimulating(true);
    setSimError(null);
    setSimNotification(null);

    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "apple_pay",
          simulate: true,
          amount: simAmount,
          merchant: simMerchant,
          card: simCard,
          category: simCategory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSimError(data.error || "Simulation failed.");
      } else {
        setSimNotification(data.notification);
      }
    } catch {
      setSimError("Network error running simulation.");
    } finally {
      setSimulating(false);
    }
  }

  const categoryMenuList = activeCategories.map((c) => c.name).join(", ");
  const sampleCurl = `curl -X POST "${webhookUrl}" \\
  -H "Authorization: Bearer ${revealedKey || "ft_live_YOUR_API_KEY"}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": "RM 18.50",
    "merchant": "Zus Coffee",
    "card": "Maybank Visa",
    "category": "Food"
  }'`;

  return (
    <AppShell user={user}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Apple Pay Shortcut Setup</h1>
          <p className="page-subtitle">
            Tap your card with Apple Pay, pick a category on your iPhone, and
            log MYR spending automatically.
          </p>
        </div>
      </div>

      <div className="two-col-grid">
        {/* Left Column: Step-by-step iOS Shortcut Guide */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">1. Your Webhook Endpoint</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText("url", webhookUrl)}
              >
                {copiedField === "url" ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === "url" ? "Copied" : "Copy URL"}
              </button>
            </div>
            <div className="code-box">
              <pre>{webhookUrl}</pre>
            </div>
            <p className="field-hint" style={{ marginTop: 8, marginBottom: 0 }}>
              Note: When deployed (e.g. on Vercel), your iPhone can reach this
              HTTPS endpoint from anywhere over 4G/5G or Wi-Fi.
            </p>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">2. Build the iPhone Automation</h2>
              <Smartphone size={17} color="var(--accent)" />
            </div>

            <ol className="step-list">
              <li className="step-item">
                <span className="step-num">1</span>
                <div className="step-body">
                  Open the <strong>Shortcuts</strong> app on your iPhone, tap{" "}
                  <strong>Automation</strong> → <strong>+</strong> →{" "}
                  <strong>Transaction</strong> (Apple Wallet).
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">2</span>
                <div className="step-body">
                  Select your Apple Pay card(s), choose{" "}
                  <strong>Run Immediately</strong>, and tap{" "}
                  <strong>New Blank Automation</strong>.
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">3</span>
                <div className="step-body">
                  Add action <strong>List</strong> with your categories:{" "}
                  <strong>{categoryMenuList}</strong>. Then add{" "}
                  <strong>Choose from List</strong> connected to that List
                  (Prompt: <em>&ldquo;Category?&rdquo;</em>).
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">4</span>
                <div className="step-body">
                  Add action <strong>Get Contents of URL</strong>:
                  <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                    <li>
                      <strong>URL</strong>: paste your webhook URL above
                    </li>
                    <li>
                      <strong>Method</strong>: <code>POST</code>
                    </li>
                    <li>
                      <strong>Header</strong>: <code>Authorization</code> →{" "}
                      <code>Bearer &lt;YOUR_API_KEY&gt;</code>
                    </li>
                    <li>
                      <strong>Request Body (JSON)</strong>:
                      <br />
                      <code>amount</code> → Shortcut Input (<em>Amount</em>)
                      <br />
                      <code>merchant</code> → Shortcut Input (<em>Merchant</em>)
                      <br />
                      <code>card</code> → Shortcut Input (<em>Card or Pass</em>)
                      <br />
                      <code>category</code> → <em>Chosen Item</em>
                    </li>
                  </ul>
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">5</span>
                <div className="step-body">
                  <em>(Optional banner)</em> Add{" "}
                  <strong>Get Dictionary Value</strong> for key{" "}
                  <code>notification</code> from <em>Contents of URL</em>, then{" "}
                  <strong>Show Notification</strong> to confirm the logged RM
                  amount and your new daily total.
                </div>
              </li>
            </ol>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Quick cURL Test</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText("curl", sampleCurl)}
              >
                {copiedField === "curl" ? <Check size={14} /> : <Copy size={14} />}
                {copiedField === "curl" ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="code-box">
              <pre>{sampleCurl}</pre>
            </div>
          </section>
        </div>

        {/* Right Column: API Keys + Live Apple Pay Tap Simulator */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Interactive Tap Simulator */}
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Simulate an Apple Pay Tap</h2>
              <span className="source-badge source-apple-pay">
                <Nfc size={11} />
                Live Test
              </span>
            </div>

            <form onSubmit={handleSimulateTap} className="form-stack">
              {simError && <p className="error-text">{simError}</p>}

              <div className="form-row">
                <div className="field">
                  <label htmlFor="sim-amount" className="field-label">
                    Amount (accepts RM format)
                  </label>
                  <input
                    id="sim-amount"
                    type="text"
                    className="input tabular"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    placeholder="RM 18.50"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="sim-card" className="field-label">
                    Apple Pay Card
                  </label>
                  <input
                    id="sim-card"
                    type="text"
                    className="input"
                    value={simCard}
                    onChange={(e) => setSimCard(e.target.value)}
                    placeholder="Maybank Visa"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="sim-merchant" className="field-label">
                  Merchant
                </label>
                <input
                  id="sim-merchant"
                  type="text"
                  className="input"
                  value={simMerchant}
                  onChange={(e) => setSimMerchant(e.target.value)}
                  placeholder="Jaya Grocer"
                />
                <div className="pill-row" style={{ marginTop: 4 }}>
                  {[
                    { m: "Jaya Grocer", a: "RM 64.20", c: "Grocery" },
                    { m: "Zus Coffee", a: "RM 11.90", c: "Food" },
                    { m: "Uniqlo MY", a: "RM 79.90", c: "Personal Spending" },
                  ].map((preset) => (
                    <button
                      key={preset.m}
                      type="button"
                      className="pill"
                      onClick={() => {
                        setSimMerchant(preset.m);
                        setSimAmount(preset.a);
                        setSimCategory(preset.c);
                      }}
                    >
                      {preset.m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">
                  Choose Category (just like the iPhone popup)
                </span>
                <div className="category-chip-grid">
                  {activeCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`category-chip ${
                        simCategory === cat.name ? "selected" : ""
                      }`}
                      onClick={() => setSimCategory(cat.name)}
                    >
                      <span
                        className="cat-dot"
                        style={{ backgroundColor: cat.color }}
                      />
                      <CategoryIcon icon={cat.icon} size={15} />
                      <span>{cat.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                id="simulate-apple-pay-btn"
                type="submit"
                className="btn btn-primary btn-full"
                disabled={simulating}
              >
                <Send size={15} />
                {simulating ? "Pushing tap..." : "Simulate Apple Pay Tap"}
              </button>
            </form>

            {simNotification && (
              <div className="ios-notif-preview" role="status">
                <span
                  className="brand-mark"
                  style={{ width: 32, height: 32, borderRadius: 9 }}
                >
                  <Nfc size={16} />
                </span>
                <div>
                  <div className="ios-notif-title">FinTrack · Just Now</div>
                  <div className="ios-notif-text">{simNotification}</div>
                </div>
              </div>
            )}
          </section>

          {/* Personal API Keys */}
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Your Shortcut API Keys</h2>
              <KeyRound size={16} color="var(--ink-muted)" />
            </div>

            <form
              onSubmit={handleCreateKey}
              style={{ display: "flex", gap: 8, marginBottom: 14 }}
            >
              <input
                type="text"
                className="input"
                placeholder="Key label (e.g. iPhone 16 Pro)"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                required
              />
              <button
                id="create-api-key-btn"
                type="submit"
                className="btn btn-primary"
                disabled={creatingKey}
              >
                <Plus size={15} />
                New Key
              </button>
            </form>

            {revealedKey && (
              <div style={{ marginBottom: 16 }}>
                <div className="field-hint" style={{ color: "var(--accent)", fontWeight: 600 }}>
                  Copy your new Bearer token now — it will not be shown again:
                </div>
                <div className="token-reveal-box">
                  <span className="token-value">{revealedKey}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => copyText("new-key", revealedKey)}
                  >
                    {copiedField === "new-key" ? (
                      <Check size={14} />
                    ) : (
                      <Copy size={14} />
                    )}
                    {copiedField === "new-key" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            {keys.length === 0 ? (
              <p className="field-hint" style={{ margin: 0 }}>
                No active keys yet. Generate one above to connect your iPhone.
              </p>
            ) : (
              <div>
                {keys.map((key) => (
                  <div key={key.id} className="list-row">
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {key.label}
                      </div>
                      <div className="field-hint mono" style={{ fontSize: 12 }}>
                        {key.keyPrefix}••••••••{" "}
                        {key.lastUsedAt
                          ? `· Used ${formatDateKey(key.lastUsedAt)} ${formatTimeShort(key.lastUsedAt)}`
                          : "· Not used yet"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => handleRevokeKey(key.id)}
                      title="Revoke key"
                      aria-label={`Revoke ${key.label}`}
                    >
                      <Trash2 size={15} color="var(--danger)" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
