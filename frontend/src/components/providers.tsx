"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import type { Session } from "next-auth";
import type { MenuItem, PermSet, PlantItem } from "@/auth";
import { apiFetch } from "@/lib/api";
import { assetUrl } from "@/lib/utils";

interface AppCtxValue {
  token: string;
  plants: PlantItem[];
  menus: MenuItem[];
  permissions: Record<string, PermSet>;
  activePlantId: string;
  setActivePlantId: (id: string) => void;
  can: (slug: string, action?: keyof PermSet) => boolean;
  appName: string;
  appLogo: string | null;
  refreshSettings: () => Promise<void>;
}

const AppCtx = createContext<AppCtxValue>({
  token: "",
  plants: [],
  menus: [],
  permissions: {},
  activePlantId: "all",
  setActivePlantId: () => {},
  can: () => false,
  appName: "Produksi Casandra",
  appLogo: null,
  refreshSettings: async () => {},
});

function InnerAppProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const s = session as any;
  const plants: PlantItem[] = s?.plants ?? [];
  const menus: MenuItem[] = s?.menus ?? [];
  const permissions: Record<string, PermSet> = s?.permissions ?? {};
  const isSuperAdmin = Boolean(s?.user?.isSuperAdmin);
  const [activePlantId, setActivePlantIdState] = useState<string>("all");
  const [appName, setAppName] = useState("Produksi Casandra");
  const [appLogo, setAppLogo] = useState<string | null>(null);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await apiFetch("/api/settings/public");
      const name = res.data?.appName || "Produksi Casandra";
      const logo = res.data?.logo || null;
      setAppName(name);
      setAppLogo(logo);
      if (typeof document !== "undefined") {
        const href = logo ? assetUrl(logo) : "/icon.svg";
        let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
        if (!link) {
          link = document.createElement("link");
          link.rel = "icon";
          document.head.appendChild(link);
        }
        link.href = href;
      }
    } catch {}
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    const saved = localStorage.getItem("casandra_active_plant");
    if (saved && (saved === "all" || plants.some((p) => String(p.id) === saved))) {
      setActivePlantIdState(saved);
    } else if (plants.length === 1) {
      setActivePlantIdState(String(plants[0].id));
    }
  }, [plants.length]);

  const setActivePlantId = (id: string) => {
    setActivePlantIdState(id);
    localStorage.setItem("casandra_active_plant", id);
  };

  const can = (slug: string, action: keyof PermSet = "view") => {
    if (isSuperAdmin) return true;
    return Boolean(permissions[slug]?.[action]);
  };

  return (
    <AppCtx.Provider
      value={{
        token: s?.accessToken ?? "",
        plants,
        menus,
        permissions,
        activePlantId,
        setActivePlantId,
        can,
        appName,
        appLogo,
        refreshSettings,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

export function useApp() {
  return useContext(AppCtx);
}

export function Providers({ children, session }: { children: React.ReactNode; session?: Session | null }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    } else if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
    }
  }, []);

  return (
    <SessionProvider session={session}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <InnerAppProvider>
          {children}
          <Toaster richColors position="top-right" />
        </InnerAppProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
