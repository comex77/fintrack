"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Nfc,
  Plus,
  Send,
  Smartphone,
  Terminal,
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

const MAC_SIGN_COMMAND =
  'plutil -convert binary1 ~/Downloads/"FinTrack Apple Pay.unsigned.shortcut" && shortcuts sign -m anyone -i ~/Downloads/"FinTrack Apple Pay.unsigned.shortcut" -o ~/Downloads/"FinTrack Apple Pay.shortcut" && open ~/Downloads/"FinTrack Apple Pay.shortcut"';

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
  const [downloadingShortcut, setDownloadingShortcut] = useState(false);
  const [shortcutReady, setShortcutReady] = useState(false);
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

  async function handleDownloadShortcut() {
    setDownloadingShortcut(true);
    try {
      const res = await fetch("/api/apple-shortcut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          label: "Apple Pay Shortcut (Auto)",
        }),
      });
      const data = await res.json();
      if (res.ok && data.plistXml) {
        const blob = new Blob([data.plistXml], {
          type: "application/x-apple-aspen-config",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = data.filename || "FinTrack Apple Pay.unsigned.shortcut";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        if (data.apiKey) {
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
        }
        setShortcutReady(true);
      }
    } finally {
      setDownloadingShortcut(false);
    }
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
            Download your pre-built Apple Shortcut on Mac, let it sync to iPhone
            via iCloud, and hook up your Apple Pay tap trigger in 20 seconds.
          </p>
        </div>
      </div>

      {/* Prominent One-Click Mac Shortcut Generator */}
      <section className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Fastest Setup: Download Pre-Built Shortcut (Mac → iPhone)
            </h2>
            <p className="field-hint" style={{ margin: "4px 0 0" }}>
              Pre-wired with your live URL, a fresh personal API key, your
              categories ({categoryMenuList}), and confirmation banner.
            </p>
          </div>
          <button
            id="download-shortcut-btn"
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadShortcut}
            disabled={downloadingShortcut}
          >
            <Download size={16} />
            {downloadingShortcut
              ? "Building Shortcut..."
              : "Generate & Download Shortcut"}
          </button>
        </div>

        {shortcutReady && (
          <div className="banner-success">
            <span>
              <strong>Downloaded!</strong> Run the 1-line command below in Mac
              Terminal to sign &amp; import it into Shortcuts (iCloud syncs it
              to your iPhone automatically).
            </span>
          </div>
        )}

        <ol className="step-list">
          <li className="step-item">
            <span className="step-num">1</span>
            <div className="step-body">
              Click <strong>Generate &amp; Download Shortcut</strong> above on
              your Mac (saves{" "}
              <code>FinTrack Apple Pay.unsigned.shortcut</code> to{" "}
              <code>~/Downloads</code>).
            </div>
          </li>
          <li className="step-item">
            <span className="step-num">2</span>
            <div className="step-body">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <span>
                  Open <strong>Terminal</strong> on your Mac, paste this
                  command, and click <strong>Add Shortcut</strong> when the
                  dialog pops up:
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText("mac-sign", MAC_SIGN_COMMAND)}
                >
                  {copiedField === "mac-sign" ? (
                    <Check size={14} />
                  ) : (
                    <Terminal size={14} />
                  )}
                  {copiedField === "mac-sign" ? "Copied" : "Copy Command"}
                </button>
              </div>
              <div className="code-box">
                <pre>{MAC_SIGN_COMMAND}</pre>
              </div>
            </div>
          </li>
          <li className="step-item">
            <span className="step-num">3</span>
            <div className="step-body">
              On your <strong>iPhone</strong>, connect the Apple Pay tap
              trigger (only 2 actions):
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                <li>
                  Open <strong>Shortcuts → Automation → + → Transaction</strong>{" "}
                  → choose your card(s) → <strong>Run Immediately</strong> →{" "}
                  <strong>New Blank Automation</strong>.
                </li>
                <li>
                  Add <strong>Text</strong> with 3 lines (tap{" "}
                  <em>Shortcut Input</em> above the keyboard for each):
                  <br />
                  Line 1: <code>Amount</code> · Line 2: <code>Merchant</code> ·
                  Line 3: <code>Card or Pass</code>
                </li>
                <li>
                  Add <strong>Run Shortcut</strong> → pick{" "}
                  <strong>FinTrack Apple Pay</strong> (it automatically passes
                  the Text above as Input). Tap <strong>Done</strong>!
                </li>
              </ul>
            </div>
          </li>
        </ol>
      </section>

      <div className="two-col-grid">
        {/* Left Column: Webhook URL + Manual Fallback */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Your Webhook Endpoint</h2>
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
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Manual iPhone Setup (Alternative)</h2>
              <Smartphone size={17} color="var(--accent)" />
            </div>

            <ol className="step-list">
              <li className="step-item">
                <span className="step-num">1</span>
                <div className="step-body">
                  <strong>Shortcuts → Automation → + → Transaction</strong> →
                  select your Apple Pay card(s) →{" "}
                  <strong>Run Immediately</strong> →{" "}
                  <strong>New Blank Automation</strong>.
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">2</span>
                <div className="step-body">
                  Add <strong>List</strong> ({categoryMenuList}) →{" "}
                  <strong>Choose from List</strong>.
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">3</span>
                <div className="step-body">
                  Add <strong>Get Contents of URL</strong> (<code>POST</code> to
                  your webhook URL above, header{" "}
                  <code>Authorization: Bearer &lt;KEY&gt;</code>, JSON body:{" "}
                  <code>amount</code>, <code>merchant</code>, <code>card</code>,{" "}
                  <code>category</code>).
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
