"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Plus,
  Settings,
  Smartphone,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";

interface AppShellProps {
  user: SessionUser;
  onQuickAdd?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Overview", mobileLabel: "Overview", icon: LayoutDashboard },
  {
    href: "/transactions",
    label: "Transactions",
    mobileLabel: "Ledger",
    icon: ListOrdered,
  },
  {
    href: "/setup-apple-pay",
    label: "Apple Pay Setup",
    mobileLabel: "Apple Pay",
    icon: Smartphone,
  },
  { href: "/settings", label: "Settings", mobileLabel: "Settings", icon: Settings },
] as const;

export function AppShell({ user, onQuickAdd, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || "U";

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand-row">
          <span
            className="brand-mark"
            style={{ overflow: "hidden", padding: 0 }}
            aria-hidden="true"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="FinTrack"
              width={34}
              height={34}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
            />
          </span>
          <div className="brand-text">
            <span className="brand-name">FinTrack</span>
            <span className="brand-sub">MYR Daily Ledger</span>
          </div>
        </div>

        {onQuickAdd ? (
          <div className="sidebar-cta">
            <button
              id="sidebar-add-expense-btn"
              type="button"
              className="btn btn-primary btn-full"
              onClick={onQuickAdd}
            >
              <Plus size={16} strokeWidth={2.4} />
              Log Expense
            </button>
          </div>
        ) : (
          <div className="sidebar-cta">
            <Link href="/?add=1" className="btn btn-primary btn-full">
              <Plus size={16} strokeWidth={2.4} />
              Log Expense
            </Link>
          </div>
        )}

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${active ? "active" : ""}`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <span className="user-avatar" aria-hidden="true">
              {initial}
            </span>
            <div className="user-meta">
              <span className="user-name">{user.name}</span>
              <span className="user-email">{user.email}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        {/* Mobile Header */}
        <header className="mobile-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span
              className="brand-mark"
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                overflow: "hidden",
                padding: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png"
                alt="FinTrack"
                width={30}
                height={30}
                style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
              />
            </span>
            <span className="brand-name">FinTrack</span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={handleLogout}
            aria-label="Sign out"
          >
            <LogOut size={17} />
          </button>
        </header>

        <main className="main-content">{children}</main>
      </div>

      {/* Mobile Floating Action Button */}
      {onQuickAdd ? (
        <button
          type="button"
          className="mobile-fab"
          onClick={onQuickAdd}
          aria-label="Log expense"
        >
          <Plus size={24} strokeWidth={2.4} />
        </button>
      ) : (
        <Link href="/?add=1" className="mobile-fab" aria-label="Log expense">
          <Plus size={24} strokeWidth={2.4} />
        </Link>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-nav-item ${active ? "active" : ""}`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
