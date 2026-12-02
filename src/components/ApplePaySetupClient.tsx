"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Nfc,
  Plus,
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
import type { PublishedShortcutInfo } from "@/lib/published-shortcut";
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
}: ApplePaySetupClientProps) {
  const activeCategories = categories.filter((c) => !c.isArchived);

  const [keys, setKeys] = useState<ApiKeySummary[]>(initialKeys);
  const [newLabel, setNewLabel] = useState("My iPhone Apple Pay");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Published 1-tap shortcut state
  const [published, setPublished] =
    useState<PublishedShortcutInfo>(initialPublished);
  const [icloudInput, setIcloudInput] = useState(
    initialPublished.icloudUrl ?? ""
  );
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [templateReady, setTemplateReady] = useState(false);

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
  const hasPublishedShortcut = Boolean(
    published.icloudUrl || published.hasSignedFile
  );

  async function copyText(id: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(id);
    setTimeout(() => setCopiedField(null), 1800);
  }

  async function handleQuickMintAndCopyKey() {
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
    setDownloadingTemplate(true);
    setPublishError(null);
    try {
      const res = await fetch("/api/apple-shortcut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          mode,
          label: "Apple Pay Shortcut (Mac)",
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
        setTemplateReady(true);
      }
    } finally {
      setDownloadingTemplate(false);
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
            ? "Published! Anyone in your household can now tap Install on iPhone directly from this page."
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
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const signedShortcutBase64 = btoa(binary);

      const res = await fetch("/api/apple-shortcut", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedShortcutBase64 }),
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
          "Signed shortcut uploaded and published inside FinTrack! You can now download/install it straight from this page on any iPhone."
        );
      }
    } catch {
      setPublishError("Failed to read shortcut file.");
    } finally {
      setPublishing(false);
      e.target.value = "";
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
            Install the FinTrack shortcut directly on iPhone and connect your
            Apple Pay card tap trigger.
          </p>
        </div>
      </div>

      {/* 1-Tap iPhone Install Card (shown prominently once published!) */}
      {hasPublishedShortcut && (
        <section
          className="card"
          style={{
            marginBottom: 20,
            borderColor: "var(--accent)",
            background: "linear-gradient(180deg, #ffffff 0%, #f4faf7 100%)",
          }}
        >
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Install FinTrack Shortcut on iPhone (1-Tap)
              </h2>
              <p className="field-hint" style={{ margin: "4px 0 0" }}>
                Ready for you or your wife — copy your personal API key, then
                tap install directly on iPhone.
              </p>
            </div>
            <Smartphone size={18} color="var(--accent)" />
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleQuickMintAndCopyKey}
              disabled={creatingKey}
            >
              {copiedField === "quick-key" ? (
                <Check size={15} />
              ) : (
                <KeyRound size={15} />
              )}
              {copiedField === "quick-key"
                ? "API Key Copied!"
                : "1. Copy My API Key"}
            </button>

            {published.icloudUrl && (
              <a
                href={published.icloudUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                <ExternalLink size={15} />
                2. Install Shortcut (iCloud)
              </a>
            )}

            {published.hasSignedFile && (
              <a
                href="/api/apple-shortcut/download"
                download="FinTrack Apple Pay.shortcut"
                className={
                  published.icloudUrl ? "btn btn-secondary" : "btn btn-primary"
                }
              >
                <Download size={15} />
                {published.icloudUrl
                  ? "Download Signed .shortcut"
                  : "2. Download Signed Shortcut"}
              </a>
            )}
          </div>

          <p className="field-hint" style={{ margin: 0 }}>
            After adding the shortcut on iPhone, link it once in{" "}
            <strong>Shortcuts → Automation → + → Transaction</strong>:{" "}
            <strong>Text</strong> (<code>Amount</code>, <code>Merchant</code>,{" "}
            <code>Card or Pass</code>) → <strong>Run Shortcut</strong> (
            <strong>FinTrack Apple Pay</strong>).
          </p>
        </section>
      )}

      {/* Owner Section: Publish Reusable Shortcut Inside FinTrack */}
      {user.role === "owner" && (
        <section className="card" style={{ marginBottom: 20 }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {hasPublishedShortcut
                  ? "Update Published In-App Shortcut"
                  : "Publish 1-Tap Shortcut Inside FinTrack (One-Time Mac Setup)"}
              </h2>
              <p className="field-hint" style={{ margin: "4px 0 0" }}>
                Sign a secret-free template once on your Mac and publish it here
                so any iPhone (yours or your wife&apos;s) installs it in 1 tap —
                iOS will prompt each person to paste their own API key.
              </p>
            </div>
          </div>

          {publishError && (
            <p className="error-text" style={{ marginBottom: 14 }}>
              {publishError}
            </p>
          )}
          {publishSuccess && (
            <div className="banner-success" style={{ marginBottom: 14 }}>
              <span>{publishSuccess}</span>
            </div>
          )}

          <ol className="step-list">
            <li className="step-item">
              <span className="step-num">1</span>
              <div className="step-body">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <button
                    id="download-template-shortcut-btn"
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownloadTemplate("template")}
                    disabled={downloadingTemplate}
                  >
                    <Download size={14} />
                    {downloadingTemplate
                      ? "Generating..."
                      : "Download Shareable Template (Recommended)"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDownloadTemplate("personal")}
                    disabled={downloadingTemplate}
                  >
                    Download Personal Copy (Key Pre-Filled)
                  </button>
                </div>
                <span className="field-hint">
                  The Shareable Template has no API key hardcoded (safe for your
                  wife too) and includes categories: {categoryMenuList}.
                </span>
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
                    Sign it on your Mac in <strong>Terminal</strong>:
                    {templateReady ? " (ready in ~/Downloads!)" : ""}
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
                <div style={{ marginBottom: 10 }}>
                  <strong>Publish inside FinTrack</strong> using{" "}
                  <em>either</em> your signed file or an iCloud Share Link:
                </div>

                <div className="two-col-grid" style={{ gap: 12 }}>
                  {/* Option A: Upload signed .shortcut file directly */}
                  <div
                    style={{
                      padding: 12,
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--border-subtle)",
                      background: "var(--bg-hover)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 6,
                      }}
                    >
                      Option A: Upload Signed File
                    </div>
                    <p
                      className="field-hint"
                      style={{ margin: "0 0 10px" }}
                    >
                      Upload <code>~/Downloads/FinTrack Apple Pay.shortcut</code>{" "}
                      directly into FinTrack.
                    </p>
                    <label className="btn btn-secondary btn-sm">
                      <Upload size={14} />
                      {publishing
                        ? "Uploading..."
                        : published.hasSignedFile
                        ? "Replace Signed .shortcut"
                        : "Upload FinTrack Apple Pay.shortcut"}
                      <input
                        type="file"
                        accept=".shortcut"
                        onChange={handleUploadSignedFile}
                        disabled={publishing}
                        style={{ display: "none" }}
                      />
                    </label>
                  </div>

                  {/* Option B: Paste iCloud Share Link (best 1-tap UX on iOS!) */}
                  <form
                    onSubmit={handleSaveIcloudUrl}
                    style={{
                      padding: 12,
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--border-subtle)",
                      background: "var(--bg-hover)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 6,
                      }}
                    >
                      Option B: Paste iCloud Link (Best 1-Tap on iOS)
                    </div>
                    <p
                      className="field-hint"
                      style={{ margin: "0 0 8px" }}
                    >
                      In Shortcuts, right-click the template →{" "}
                      <strong>Share → Copy iCloud Link</strong>.
                    </p>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        type="url"
                        className="input"
                        style={{ padding: "7px 10px", fontSize: 13 }}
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
                </div>
              </div>
            </li>
          </ol>
        </section>
      )}

      <div className="two-col-grid">
        {/* Left Column: iPhone Automation Hookup + Webhook URL */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Link Apple Pay Tap on iPhone</h2>
              <Smartphone size={17} color="var(--accent)" />
            </div>

            <ol className="step-list">
              <li className="step-item">
                <span className="step-num">1</span>
                <div className="step-body">
                  Open <strong>Shortcuts → Automation → + → Transaction</strong>{" "}
                  → pick your Apple Pay card(s) →{" "}
                  <strong>Run Immediately</strong> →{" "}
                  <strong>New Blank Automation</strong>.
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">2</span>
                <div className="step-body">
                  Add <strong>Text</strong> with 3 lines (tap{" "}
                  <em>Shortcut Input</em> above the keyboard for each):
                  <br />
                  Line 1: <code>Amount</code> · Line 2: <code>Merchant</code> ·
                  Line 3: <code>Card or Pass</code>
                </div>
              </li>
              <li className="step-item">
                <span className="step-num">3</span>
                <div className="step-body">
                  Add <strong>Run Shortcut</strong> → choose{" "}
                  <strong>FinTrack Apple Pay</strong> (auto-passes the Text
                  above as Input) → tap <strong>Done</strong>!
                </div>
              </li>
            </ol>
          </section>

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

        {/* Right Column: Live Simulator + Personal API Keys */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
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
                <div
                  className="field-hint"
                  style={{ color: "var(--accent)", fontWeight: 600 }}
                >
                  Copy your Bearer token now — it will not be shown again:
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
