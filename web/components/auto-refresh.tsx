"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reload the server data of the current page on a timer, so a second screen follows the first. */
export function AutoRefresh({ seconds = 4 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
