// src/components/refresh-while-running.tsx
// Reloads the page's data every few seconds while a dealer's import runs
// (Admin → Dealers, 2026-12-28), so the result appears by itself.

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function RefreshWhileRunning() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
