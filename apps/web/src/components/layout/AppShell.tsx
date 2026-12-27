"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Ellipsis, Globe, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AppShell as Shell, Banner, BhiniMark, Button, Icon, Logo, Sheet, cx } from "@bhini/ui";

import api from "@/lib/api";
import { clearAuth, getRefreshToken } from "@/lib/auth";

import { PHONE_TABS, isActive, titleFor, visibleGroups, type NavGroup } from "./nav";

/** TASK-19 C1: the customer website, from NEXT_PUBLIC_SHOP_URL (hidden when unset). */
const SHOP_URL = process.env.NEXT_PUBLIC_SHOP_URL ?? "";

interface CurrentUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
}

/** Pages that would say "Owner only" when they don't know who is signed in. */
const NEEDS_ROLE = /^\/(reports|activity|users|settings|imports|stock\/import)/;

const PIN_KEY = "bh-ops-rail-pinned";

function readPinned(): boolean {
  try {
    return window.localStorage.getItem(PIN_KEY) === "1";
  } catch {
    return false;
  }
}

function roleLabel(role?: string) {
  return role === "ADMIN" ? "Owner" : role === "EMPLOYEE" ? "Staff" : "—";
}

function initial(user: CurrentUser | null) {
  return user?.fullName?.charAt(0).toUpperCase() ?? "U";
}

/** OPS app shell: sidebar ≥ 1025 px, icon rail 601–1024 px (pin to full sidebar), top bar + role tabs ≤ 600 px. */
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pinned, setPinned] = useState(readPinned);
  const [who, setWho] = useState({ path: "", message: "" }); // why we could not ask who is signed in, on which page

  useEffect(() => {
    const failed = (e: Event) => setWho({ path: window.location.pathname, message: (e as CustomEvent<string>).detail });
    window.addEventListener("bhini:who", failed);
    return () => window.removeEventListener("bhini:who", failed);
  }, []);

  // Same role source as before: GET /users/me; anything but ADMIN (or a failed call) is Staff.
  useEffect(() => {
    async function run() {
      try {
        const response = await api.get("/users/me");
        setUser(response.data?.data ?? null);
      } catch (error) {
        console.error("Failed to load current user:", error);
      }
    }
    void run();
  }, []);

  const isOwner = user?.role === "ADMIN";
  const groups = visibleGroups(isOwner);

  function togglePin() {
    setPinned((p) => {
      try {
        window.localStorage.setItem(PIN_KEY, p ? "0" : "1");
      } catch {
        /* storage blocked: pin lasts for this page only */
      }
      return !p;
    });
  }

  async function handleLogout() {
    setMoreOpen(false);
    try {
      const refreshToken = getRefreshToken();
      if (refreshToken) {
        await api.post("/auth/logout", { refreshToken });
      }
    } finally {
      clearAuth();
      router.replace("/login");
      router.refresh();
    }
  }

  const tabs = PHONE_TABS[isOwner ? "owner" : "staff"];
  const tabHrefs = new Set(tabs.map((t) => t.href));
  const moreActive = !tabs.some((t) => isActive(pathname, t.href));
  const moreGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !tabHrefs.has(i.href)) }))
    .filter((g) => g.items.length > 0);

  return (
    <Shell
      railPinned={pinned}
      topBarPhoneOnly
      sidebar={
        <Sidebar groups={groups} pathname={pathname} user={user} onLogout={handleLogout} pinned={pinned} onUnpin={togglePin} />
      }
      rail={<Rail groups={groups} pathname={pathname} onPin={togglePin} onLogout={handleLogout} />}
      topBar={
        <div className="flex h-14 items-center gap-3 px-4">
          <Link href="/" aria-label="Bhini Naturals home" className="shrink-0 text-ink">
            <BhiniMark size={30} />
          </Link>
          <p className="min-w-0 flex-1 truncate font-display text-lg font-bold tracking-[-0.02em] text-ink">
            {titleFor(pathname, isOwner)}
          </p>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label={`Account and more: ${user?.fullName ?? "user"}`}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-leaf-700 text-sm font-bold text-white"
          >
            {initial(user)}
          </button>
        </div>
      }
      bottomTabs={
        <ul className="grid grid-cols-5">
          {tabs.map((t) => {
            const active = isActive(pathname, t.href);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cx("flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold", active ? "text-leaf-700" : "text-grey-600")}
                >
                  <span className={cx("grid h-7 w-12 place-items-center rounded-full", active && "bg-leaf-200")}>
                    <Icon icon={t.icon} size={20} />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className={cx("flex min-h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold", moreActive ? "text-leaf-700" : "text-grey-600")}
            >
              <span className={cx("grid h-7 w-12 place-items-center rounded-full", moreActive && "bg-leaf-200")}>
                <Icon icon={Ellipsis} size={20} />
              </span>
              More
            </button>
          </li>
        </ul>
      }
    >
      {/* TASK-27: Staff read these screens on a phone, so nothing in them is under 16 px. */}
      <div className={cx("mx-auto w-full max-w-[1280px] px-4 py-5 @tablet:px-6 @tablet:py-7 @desktop:px-8", user && !isOwner && "bh-read")}>
        {who.path === pathname && (
          <div className="mb-4">
            <Banner tone="error" title="This page could not be loaded completely" action={<Button variant="quiet" onClick={() => window.location.reload()}>Try again</Button>}>{who.message}</Banner>
          </div>
        )}
        {who.path === pathname && NEEDS_ROLE.test(pathname) ? null : children}
      </div>

      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        footer={
          <button
            type="button"
            onClick={handleLogout}
            className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-ink px-4 text-sm font-semibold text-white"
          >
            <Icon icon={LogOut} size={18} />
            Logout
          </button>
        }
      >
        <UserCard user={user} />
        <nav aria-label="More navigation" className="mt-4 space-y-5">
          {moreGroups.map((g) => (
            <div key={g.label}>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-grey-600">{g.label}</p>
              <ul className="grid grid-cols-2 gap-2">
                {g.items.map((i) => {
                  const active = isActive(pathname, i.href);
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={() => setMoreOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cx(
                          "flex min-h-12 items-center gap-2.5 rounded-[12px] border px-3 text-sm font-semibold",
                          active ? "border-leaf-700 bg-leaf-200 text-leaf-700" : "border-line bg-white text-ink",
                        )}
                      >
                        <Icon icon={i.icon} size={18} />
                        {i.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {SHOP_URL && (
          <a href={SHOP_URL} target="_blank" rel="noopener noreferrer" className="mt-5 flex min-h-12 items-center gap-2.5 rounded-[12px] border border-line bg-white px-3 text-sm font-semibold text-leaf-700">
            <Icon icon={Globe} size={18} />
            View website
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </Sheet>
    </Shell>
  );
}

function UserCard({ user, compact = false }: { user: CurrentUser | null; compact?: boolean }) {
  return (
    <div className={cx("flex items-center gap-3 rounded-[14px] bg-paper", compact ? "p-2.5" : "p-3")}>
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-leaf-700 text-sm font-bold text-white">
        {initial(user)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">{user?.fullName ?? "Loading..."}</span>
        <span className="block text-xs text-grey-600">{roleLabel(user?.role)}</span>
      </span>
    </div>
  );
}

function Sidebar({
  groups,
  pathname,
  user,
  onLogout,
  pinned,
  onUnpin,
}: {
  groups: NavGroup[];
  pathname: string;
  user: CurrentUser | null;
  onLogout: () => void;
  pinned: boolean;
  onUnpin: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-[72px] items-center justify-between gap-2 border-b border-line px-5">
        {/* Accessible name comes from the visible "bhini NATURALS" text (WCAG 2.5.3). */}
        <Link href="/" title="Dashboard">
          <Logo />
        </Link>
        {pinned && (
          <button
            type="button"
            onClick={onUnpin}
            aria-label="Collapse to icon rail"
            className="grid size-10 place-items-center rounded-full text-grey-700 hover:bg-paper @desktop/shell:hidden"
          >
            <Icon icon={PanelLeftClose} size={20} />
          </button>
        )}
      </div>

      <nav aria-label="Sections" className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-grey-600">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => {
                const active = isActive(pathname, i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "relative flex min-h-10 items-center gap-3 rounded-[12px] px-3 text-sm font-medium transition-colors",
                        active ? "bg-leaf-200 font-semibold text-leaf-700" : "text-ink hover:bg-paper",
                      )}
                    >
                      {active && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-sand-500" />}
                      <Icon icon={i.icon} size={19} />
                      {i.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {SHOP_URL && (
        <a href={SHOP_URL} target="_blank" rel="noopener noreferrer" data-testid="view-website" className="mx-3 mb-2 flex min-h-11 items-center gap-3 rounded-[12px] border border-line bg-white px-3 text-sm font-semibold text-leaf-700 hover:bg-paper">
          <Icon icon={Globe} size={19} />
          View website
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      <div className="flex items-center gap-2 border-t border-line p-3">
        <div className="min-w-0 flex-1"><UserCard user={user} compact /></div>
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[12px] border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-paper"
        >
          <Icon icon={LogOut} size={18} />
          Logout
        </button>
      </div>
    </div>
  );
}

function Rail({
  groups,
  pathname,
  onPin,
  onLogout,
}: {
  groups: NavGroup[];
  pathname: string;
  onPin: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center">
      <Link href="/" aria-label="Bhini Naturals home" className="grid h-[72px] w-full shrink-0 place-items-center border-b border-line text-ink">
        <BhiniMark size={34} />
      </Link>
      <nav aria-label="Sections" className="w-full flex-1 overflow-y-auto py-2">
        {groups.map((g, gi) => (
          <ul key={g.label} className={cx("space-y-0.5 px-1.5", gi > 0 && "mt-2 border-t border-line pt-2")}>
            {g.items.map((i) => {
              const active = isActive(pathname, i.href);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    title={i.label}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[10.5px] font-semibold leading-tight",
                      active ? "bg-leaf-200 text-leaf-700" : "text-grey-700 hover:bg-paper",
                    )}
                  >
                    <Icon icon={i.icon} size={20} />
                    <span>{i.short}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </nav>
      <div className="w-full space-y-1 border-t border-line p-1.5">
        <button
          type="button"
          onClick={onPin}
          aria-label="Pin full sidebar"
          title="Pin full sidebar"
          className="flex min-h-12 w-full items-center justify-center rounded-[12px] text-grey-700 hover:bg-paper"
        >
          <Icon icon={PanelLeftOpen} size={20} />
        </button>
        <button
          type="button"
          onClick={onLogout}
          aria-label="Logout"
          title="Logout"
          className="flex min-h-12 w-full items-center justify-center rounded-[12px] text-ink hover:bg-paper"
        >
          <Icon icon={LogOut} size={20} />
        </button>
      </div>
    </div>
  );
}
