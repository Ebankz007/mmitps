"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Meta Pixel — public pages only.
 *
 * Replaces the previous attempt, which could not ship: it called useEffect in
 * a Server Component (app/admin/layout.tsx exports `metadata`, so it cannot be
 * made a client component either), loaded the wrong SDK (sdk.js instead of
 * fbevents.js), and hardcoded META_PIXEL_ID = "YOUR_META_PIXEL_ID".
 *
 * Now:
 *  - the ID comes from NEXT_PUBLIC_META_PIXEL_ID (never committed),
 *  - with no ID set the component renders NOTHING — no script, no request,
 *  - /admin and /dashboard are never tracked.
 *
 * To enable: set NEXT_PUBLIC_META_PIXEL_ID on the server/build, done.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";
const isEnabled = PIXEL_ID.length > 0 && !PIXEL_ID.startsWith("YOUR_");

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
};

declare global {
  interface Window {
    fbq?: Fbq;
  }
}

export default function MetaPixel() {
  const pathname = usePathname() || "";
  const excluded =
    pathname.startsWith("/admin") || pathname.startsWith("/dashboard");

  useEffect(() => {
    if (!isEnabled || excluded) return;

    const track = () => {
      window.fbq?.("track", "PageView");
    };

    if (window.fbq) {
      track();
      return;
    }

    // Canonical Meta Pixel loader (fbevents.js).
    const w = window as unknown as Record<string, unknown>;
    w.fbq = function (...args: unknown[]) {
      const fn = (w.fbq as Fbq) || function () {};
      ((fn.callMethod ? fn.callMethod : fn.queue)?.push as (a: unknown[]) => void)(
        args
      );
    } as Fbq;
    const fbq = w.fbq as Fbq;
    if (!fbq.queue) fbq.queue = [];

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.onload = track;
    document.head.appendChild(script);

    window.fbq?.("init", PIXEL_ID);
    track();
  }, [excluded, pathname]);

  // Nothing to render: tracking is env-gated, not markup-gated.
  return null;
}
