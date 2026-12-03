"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Nfc,
  Send,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { CategoryIcon } from "./CategoryIcon";
import type { CategoryOption } from "./TransactionModal";
import type { SessionUser } from "@/lib/auth";
import type {
  LastWebhookLog,
  PublishedShortcutInfo,
} from "@/lib/published-shortcut";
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
  initialPublished: PublishedShortcutInfo;
  lastWebhook: LastWebhookLog | null;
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
  initialPublished,
  lastWebhook,
}: ApplePaySetupClientProps) {
  const activeCategories = categories.filter((c) => !c.isArchived);

  const [keys, setKeys] = useState<ApiKeySummary[]>(initialKeys);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Published shortcut state
  const [published, setPublished] =
    useState<PublishedShortcutInfo>(initialPublished);
  const [icloudInput, setIcloudInput] = useState(
    initialPublished.icloudUrl ?? ""
  );
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  // Clean collapsible drawer for Advanced / Keys / Publish
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"keys" | "publish" | "webhook">(
    "keys"
  );

  const origin = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin
  );

  // Live Tap Simulator state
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
  const hasPublished = Boolean(published.icloudUrl || published.hasSignedFile);

  async function copyText(id: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(id);
    setTimeout(() => setCopiedField(null), 1800);
  }

  async function handleMintAndCopyKey() {
    setCreatingKey(true);
    try {
      const res = await fetch("/api/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: `${user.name}'s iPhone` }),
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
        await copyText("quick-key", data.apiKey.rawKey);
      }
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleDownloadTemplate(mode: "template" | "personal") {
    setDownloading(true);
    setPublishError(null);
    try {
      const res = await fetch("/api/apple-shortcut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          mode,
          label: `${user.name}'s Shortcut`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.plistXml) {
        const blob = new Blob([data.plistXml], {
          type: "application/octet-stream",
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
      }
    } finally {
      setDownloading(false);
    }
  }

  async function handleSaveIcloudUrl(e: React.FormEvent) {
    e.preventDefault();
    setPublishing(true);
    setPublishError(null);
    setPublishSuccess(null);
    try {
      const res = await fetch("/api/apple-shortcut", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ icloudUrl: icloudInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(data.error || "Could not save iCloud link.");
      } else {
        setPublished({
          icloudUrl: data.icloudUrl,
          hasSignedFile: data.hasSignedFile,
          updatedAt: data.updatedAt,
        });
        setPublishSuccess(
          data.icloudUrl
            ? "Saved! The 1-tap Install button is now live in Step 2."
            : "iCloud link removed."
        );
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handleUploadSignedFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPublishing(true);
    setPublishError(null);
    setPublishSuccess(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const res = await fetch("/api/apple-shortcut", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedShortcutBase64: btoa(binary) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(data.error || "Could not upload signed shortcut.");
      } else {
        setPublished({
          icloudUrl: data.icloudUrl,
          hasSignedFile: data.hasSignedFile,
          updatedAt: data.updatedAt,
        });
        setPublishSuccess(
          "Signed shortcut saved! Anyone can download it directly in Step 2."
        );
      }
    } finally {
      setPublishing(false);
      e.target.value = "";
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

  return (
    <AppShell user={user}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Apple Pay Setup</h1>
          <p className="page-subtitle">
            3 quick steps to log every Apple Pay tap in MYR automatically.
          </p>
        </div>
      </div>

      {lastWebhook && (
        <div
          className={lastWebhook.ok ? "banner-success" : "banner-warning"}
          role="status"
          style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}
        >
          <div>
            <strong>
              Last iPhone Tap ({formatDateKey(lastWebhook.timestamp)}{" "}
              {formatTimeShort(lastWebhook.timestamp)}) —{" "}
              {lastWebhook.ok ? "Saved" : `Failed (HTTP ${lastWebhook.status})`}
            </strong>
            : {lastWebhook.message}
          </div>
          <div className="mono" style={{ fontSize: 12, opacity: 0.85, wordBreak: "break-all" }}>
            Received: {lastWebhook.receivedPreview}
          </div>
        </div>
      )}

      {/* Main 2-Card Clean Layout */}
      <div className="two-col-grid">
        {/* Card 1: Clean 3-Step Setup */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Set Up Your iPhone</h2>
            <Smartphone size={17} color="var(--accent)" />
          </div>

          {/* Step 1: API Key */}
          <div className="setup-step-block">
            <div className="setup-step-head">
              <span className="step-num">1</span>
              <span className="setup-step-title">Copy your personal key</span>
            </div>
            <div className="setup-step-content">
              <p className="field-hint" style={{ margin: 0 }}>
                Links your iPhone taps to your account ({user.name}).
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  id="quick-copy-api-key-btn"
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleMintAndCopyKey}
                  disabled={creatingKey}
                >
                  {copiedField === "quick-key" ? (
                    <Check size={14} />
                  ) : (
                    <KeyRound size={14} />
                  )}
                  {copiedField === "quick-key"
                    ? "Copied to Clipboard!"
                    : creatingKey
                    ? "Creating..."
                    : "Generate & Copy API Key"}
                </button>
              </div>
              {revealedKey && (
                <div className="token-reveal-box" style={{ marginTop: 2 }}>
                  <span className="token-value">{revealedKey}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => copyText("revealed", revealedKey)}
                  >
                    {copiedField === "revealed" ? (
                      <Check size={13} />
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Install Shortcut */}
          <div className="setup-step-block">
            <div className="setup-step-head">
              <span className="step-num">2</span>
              <span className="setup-step-title">Install the shortcut</span>
            </div>
            <div className="setup-step-content">
              {hasPublished ? (
                <>
                  <p className="field-hint" style={{ margin: 0 }}>
                    Tap below on your iPhone and paste your key when prompted.
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {published.icloudUrl && (
                      <a
                        href={published.icloudUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        <ExternalLink size={14} />
                        Install FinTrack Shortcut
                      </a>
                    )}
                    {published.hasSignedFile && (
                      <a
                        href="/api/apple-shortcut/download"
                        download="FinTrack Apple Pay.shortcut"
                        className={
                          published.icloudUrl
                            ? "btn btn-secondary btn-sm"
                            : "btn btn-primary btn-sm"
                        }
                      >
                        <Download size={14} />
                        Download Signed File
                      </a>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="field-hint" style={{ margin: 0 }}>
                    Download on Mac, run the sign command in Terminal, then
                    AirDrop to iPhone (or save the iCloud link below for 1-tap
                    installs).
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      id="download-template-shortcut-btn"
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleDownloadTemplate("template")}
                      disabled={downloading}
                    >
                      <Download size={14} />
                      {downloading ? "Building..." : "Download Shortcut (Mac)"}
                    </button>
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
                      {copiedField === "mac-sign"
                        ? "Command Copied!"
                        : "Copy Mac Command"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Step 3: Link Apple Pay Tap */}
          <div className="setup-step-block">
            <div className="setup-step-head">
              <span className="step-num">3</span>
              <span className="setup-step-title">
                Link Apple Pay tap on iPhone
              </span>
            </div>
            <div className="setup-step-content">
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  fontSize: 13.5,
                  color: "var(--ink-secondary)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <li>
                  Open <strong>Shortcuts → Automation → + → Transaction</strong>{" "}
                  → pick your card(s) → <strong>Run Immediately</strong> →{" "}
                  <strong>New Blank Automation</strong>.
                </li>
                <li>
                  Add <strong>Text</strong> with 3 lines from{" "}
                  <em>Shortcut Input</em>: <code>Amount</code>,{" "}
                  <code>Merchant</code>, <code>Card or Pass</code>.
                </li>
                <li>
                  Add <strong>Run Shortcut</strong> → choose{" "}
                  <strong>FinTrack Apple Pay</strong> → tap{" "}
                  <strong>Done</strong>.
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Card 2: Test Tap Simulator */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Test an Apple Pay Tap</h2>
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
                  Amount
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
                  Card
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
              <span className="field-label">Category</span>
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
              {simulating ? "Sending..." : "Simulate Apple Pay Tap"}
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
      </div>

      {/* Collapsible Advanced Drawer: Keys, Publish Shared Link, Webhook */}
      <section className="drawer-card">
        <button
          type="button"
          className="drawer-trigger"
          onClick={() => setDrawerOpen((prev) => !prev)}
          aria-expanded={drawerOpen}
        >
          <span>
            Manage Keys &amp; Shortcut Settings{" "}
            <span className="card-meta" style={{ fontWeight: 500 }}>
              · {keys.length} active {keys.length === 1 ? "key" : "keys"}
            </span>
          </span>
          {drawerOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {drawerOpen && (
          <div className="drawer-body">
            <div
              className="segmented"
              role="tablist"
              style={{ marginBottom: 18 }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === "keys"}
                className={`segmented-btn ${
                  drawerTab === "keys" ? "active" : ""
                }`}
                onClick={() => setDrawerTab("keys")}
              >
                API Keys ({keys.length})
              </button>
              {user.role === "owner" && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === "publish"}
                  className={`segmented-btn ${
                    drawerTab === "publish" ? "active" : ""
                  }`}
                  onClick={() => setDrawerTab("publish")}
                >
                  Publish 1-Tap Link
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === "webhook"}
                className={`segmented-btn ${
                  drawerTab === "webhook" ? "active" : ""
                }`}
                onClick={() => setDrawerTab("webhook")}
              >
                Webhook URL
              </button>
            </div>

            {drawerTab === "keys" && (
              <div>
                {keys.length === 0 ? (
                  <p className="field-hint" style={{ margin: 0 }}>
                    No keys yet. Click &ldquo;Generate &amp; Copy API Key&rdquo;
                    in Step 1 above.
                  </p>
                ) : (
                  keys.map((key) => (
                    <div key={key.id} className="list-row">
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>
                          {key.label}
                        </div>
                        <div
                          className="field-hint mono"
                          style={{ fontSize: 12 }}
                        >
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
                  ))
                )}
              </div>
            )}

            {drawerTab === "publish" && user.role === "owner" && (
              <div className="form-stack">
                {publishError && <p className="error-text">{publishError}</p>}
                {publishSuccess && (
                  <div className="banner-success" style={{ marginBottom: 0 }}>
                    <span>{publishSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSaveIcloudUrl} className="field">
                  <label htmlFor="icloud-url-input" className="field-label">
                    iCloud Shortcuts Link (shown as 1-tap button in Step 2)
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      id="icloud-url-input"
                      type="url"
                      className="input"
                      placeholder="https://www.icloud.com/shortcuts/..."
                      value={icloudInput}
                      onChange={(e) => setIcloudInput(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={publishing}
                    >
                      <Link2 size={14} />
                      Save
                    </button>
                  </div>
                </form>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    paddingTop: 8,
                    borderTop: "1px solid var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDownloadTemplate("template")}
                    disabled={downloading}
                  >
                    <Download size={14} />
                    Download Template (Mac)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => copyText("mac-sign-adv", MAC_SIGN_COMMAND)}
                  >
                    {copiedField === "mac-sign-adv" ? (
                      <Check size={14} />
                    ) : (
                      <Terminal size={14} />
                    )}
                    {copiedField === "mac-sign-adv"
                      ? "Copied!"
                      : "Copy Sign Command"}
                  </button>
                  <label className="btn btn-secondary btn-sm">
                    <Upload size={14} />
                    {published.hasSignedFile
                      ? "Replace Signed .shortcut"
                      : "Upload Signed .shortcut"}
                    <input
                      type="file"
                      accept=".shortcut"
                      onChange={handleUploadSignedFile}
                      disabled={publishing}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </div>
            )}

            {drawerTab === "webhook" && (
              <div className="form-stack">
                <div className="field">
                  <span className="field-label">POST Endpoint</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      className="input mono"
                      value={webhookUrl}
                      readOnly
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => copyText("url", webhookUrl)}
                    >
                      {copiedField === "url" ? (
                        <Check size={14} />
                      ) : (
                        <Copy size={14} />
                      )}
                      {copiedField === "url" ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <p className="field-hint" style={{ margin: 0 }}>
                  Header: <code>Authorization: Bearer &lt;API_KEY&gt;</code> ·
                  JSON body:{" "}
                  <code>
                    &#123;&quot;amount&quot;, &quot;merchant&quot;,
                    &quot;card&quot;, &quot;category&quot;&#125;
                  </code>
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </AppShell>
  );
}
