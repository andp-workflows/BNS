"use client";

import type { ReactNode } from "react";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import AppShell from "./AppShell";
import { getRefreshToken, subscribeToAuth } from "@/lib/auth";

interface AppLayoutWrapperProps {
  children: ReactNode;
}

export default function AppLayoutWrapper({ children }: AppLayoutWrapperProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/login" || pathname.startsWith("/login/");
  const isAuthenticated = useSyncExternalStore(
    subscribeToAuth,
    () => Boolean(getRefreshToken()),
    () => false,
  );

  useEffect(() => {
    if (!isLogin && !getRefreshToken()) {
      router.replace("/login");
    }
  }, [isLogin, router]);

  if (isLogin) {
    return <>{children}</>;
  }

  if (!isAuthenticated) return null;

  return <AppShell>{children}</AppShell>;
}
