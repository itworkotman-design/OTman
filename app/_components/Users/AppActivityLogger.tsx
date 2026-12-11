"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { activityAppForPath } from "@/lib/auth/activityApp";

// Tells the server when the person moves to another app (Dashboard, Users, Booking, Website, Archive), so the service
// log's [activity] trail shows "OPEN app archive". Moving between pages of the same app sends nothing. Logs the first
// app of each page load too, so arriving from the login page or a bookmark shows up.
export default function AppActivityLogger() {
  const pathname = usePathname();
  const lastApp = useRef<string | null>(null);

  useEffect(() => {
    const app = activityAppForPath(pathname);
    if (!app || app === lastApp.current) return;
    lastApp.current = app;

    void fetch("/api/auth/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      cache: "no-store",
      keepalive: true,
      body: JSON.stringify({ app }),
    }).catch(() => {});
  }, [pathname]);

  return null;
}
