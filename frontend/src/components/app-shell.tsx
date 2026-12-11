"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import {
  Building2, ChevronDown, ChevronRight, Factory, LogOut, Menu as MenuIcon,
  Moon, PanelLeftClose, PanelLeftOpen, Sun, X,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { DynamicIcon } from "@/components/dynamic-icon";
import { assetUrl, cn } from "@/lib/utils";
import type { MenuItem } from "@/auth";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();
  const { menus, plants, activePlantId, setActivePlantId, appName, appLogo } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<number, boolean>>({});

  const user = session?.user as any;
  const topMenus = menus.filter((m) => !m.parentId);
  const childrenOf = (id: number) => menus.filter((m) => m.parentId === id);

  const isGroupOpen = (m: MenuItem) => {
    if (openGroups[m.id] !== undefined) return openGroups[m.id];
    return childrenOf(m.id).some((c) => c.path && pathname.startsWith(c.path));
  };

  const renderNav = (onNavigate?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
      {topMenus.map((m) => {
        const subs = childrenOf(m.id);
        if (subs.length > 0) {
          const open = isGroupOpen(m);
          const groupActive = subs.some((c) => c.path && pathname.startsWith(c.path));
          return (
            <div key={m.id} className="space-y-0.5 pt-1">
              <button
                onClick={() => setOpenGroups((p) => ({ ...p, [m.id]: !open }))}
                className={cn(
                  "w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer",
                  groupActive
                    ? "text-foreground bg-accent/50"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  collapsed && "justify-center px-2"
                )}
                title={collapsed ? m.label : undefined}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <DynamicIcon name={m.icon} className={cn("h-4 w-4 shrink-0", groupActive && "text-primary")} />
                  {!collapsed && <span className="truncate">{m.label}</span>}
                </span>
                {!collapsed && (open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />)}
              </button>
              {!collapsed && open && (
                <div className="pl-3.5 space-y-0.5 border-l border-border/80 ml-4 my-1">
                  {subs.map((sub) => {
                    const active = sub.path
                      ? pathname === sub.path ||
                        (pathname.startsWith(sub.path + "/") &&
                          !subs.some(
                            (o) => o.id !== sub.id && o.path && o.path.length > sub.path!.length && (pathname === o.path || pathname.startsWith(o.path + "/"))
                          ))
                      : false;
                    return (
                      <Link
                        key={sub.id}
                        href={sub.path || "#"}
                        onClick={onNavigate}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all",
                          active
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                        )}
                      >
                        <DynamicIcon name={sub.icon} className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        const active = m.path ? pathname === m.path || pathname.startsWith(m.path + "/") : false;
        return (
          <Link
            key={m.id}
            href={m.path || "#"}
            onClick={onNavigate}
            title={collapsed ? m.label : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
              collapsed && "justify-center px-2",
              active
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            )}
          >
            <DynamicIcon name={m.icon} className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{m.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  const mobileQuick = [
    { label: "Dashboard", path: "/dashboard", icon: "LayoutDashboard" },
    { label: "Pembelian", path: "/master/purchases", icon: "ShoppingCart" },
    { label: "Produksi", path: "/productions", icon: "Factory" },
    { label: "Stok", path: "/stocks/plant", icon: "PackageCheck" },
    { label: "Keuangan", path: "/finance", icon: "Wallet" },
  ];

  const initials = (user?.name || "C")
    .split(" ")
    .slice(0, 2)
    .map((x: string) => x[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-background overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r bg-card transition-all duration-200 sticky top-0 h-screen shrink-0",
          collapsed ? "w-[68px]" : "w-64"
        )}
      >
        <div className="h-14 flex items-center justify-between px-3.5 border-b">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            {appLogo ? (
              <img src={assetUrl(appLogo)} alt={appName} className="h-8 w-8 rounded-xl object-cover border shrink-0 bg-background" />
            ) : (
              <div className="h-8 w-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-xs">
                <Factory className="h-4 w-4" />
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate leading-none tracking-tight">{appName}</p>
                <p className="text-[11px] text-muted-foreground truncate mt-1">Multi-Plant Konveksi</p>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            title={collapsed ? "Perluas Sidebar" : "Ciutkan Sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {renderNav()}

        {!collapsed && (
          <div className="p-3 border-t bg-muted/20">
            <div className="flex items-center gap-2.5 rounded-xl bg-background border px-3 py-2">
              <div className="h-7 w-7 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate leading-none">{user?.name}</p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">{user?.roleName}</p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-card h-full flex flex-col border-r shadow-2xl">
            <div className="h-14 flex items-center justify-between px-4 border-b">
              <div className="flex items-center gap-2.5">
                {appLogo ? (
                  <img src={assetUrl(appLogo)} alt={appName} className="h-8 w-8 rounded-xl object-cover border shrink-0 bg-background" />
                ) : (
                  <div className="h-8 w-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
                    <Factory className="h-4 w-4" />
                  </div>
                )}
                <span className="font-semibold text-sm">{appName}</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card/85 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-1.5 rounded-lg border bg-background hover:bg-muted">
              <MenuIcon className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 rounded-xl border bg-background px-3 py-1.5 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
              <select
                value={activePlantId}
                onChange={(e) => setActivePlantId(e.target.value)}
                className="bg-transparent text-xs sm:text-sm font-medium focus:outline-none cursor-pointer pr-1 max-w-[165px] sm:max-w-[260px]"
                aria-label="Pilih Plant Aktif"
              >
                {plants.length > 1 && <option value="all">Semua Plant ({plants.length})</option>}
                {plants.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="p-2 rounded-xl border bg-background hover:bg-muted transition-colors cursor-pointer"
              title="Ubah Tema Terang/Gelap"
            >
              <Sun className="h-4 w-4 hidden dark:block" />
              <Moon className="h-4 w-4 block dark:hidden" />
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l">
              <div className="h-7 w-7 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-semibold">
                {initials}
              </div>
              <div className="text-left">
                <p className="text-xs font-medium leading-none">{user?.name}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{user?.roleName}</p>
              </div>
            </div>

            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="p-2 rounded-xl border bg-background text-muted-foreground hover:text-destructive hover:border-destructive/30 hover:bg-destructive/10 transition-colors cursor-pointer"
              title="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-card/95 backdrop-blur-md grid grid-cols-5 h-14">
          {mobileQuick.map((q) => {
            const active = pathname === q.path || pathname.startsWith(q.path + "/");
            return (
              <Link
                key={q.path}
                href={q.path}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <DynamicIcon name={q.icon} className="h-4 w-4" />
                <span>{q.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
