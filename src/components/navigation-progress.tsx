"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Shown only if a navigation takes longer than this, so instant ones don't flash. */
const SHOW_DELAY_MS = 120;
/** Give up if the page never changes (e.g. the click was cancelled). */
const MAX_DURATION_MS = 10000;

/** Same-origin link to another page, opened in this tab: a client navigation is about to start. */
function isNavigationClick(e: MouseEvent): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || !a.href || a.hasAttribute("download")) return false;
  const target = a.getAttribute("target");
  if (target && target !== "_self") return false;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return false;
  // Same page (or only the #hash differs): nothing to load.
  if (url.pathname === location.pathname && url.search === location.search) return false;
  // Files and API routes are not pages.
  if (url.pathname.startsWith("/api/")) return false;
  return true;
}

function Bar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const active = useRef(false);
  const renderedUrl = useRef("");
  const timers = useRef<{ show?: number; trickle?: number; hide?: number; giveUp?: number }>({});

  const clearTimers = () => {
    const t = timers.current;
    window.clearTimeout(t.show);
    window.clearInterval(t.trickle);
    window.clearTimeout(t.hide);
    window.clearTimeout(t.giveUp);
    timers.current = {};
  };

  const start = () => {
    clearTimers();
    active.current = true;
    setProgress(8);
    timers.current.show = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    // Creep toward 90%, slowing down as it gets closer.
    timers.current.trickle = window.setInterval(() => {
      setProgress((p) => (p < 90 ? p + (90 - p) * 0.08 : p));
    }, 200);
    timers.current.giveUp = window.setTimeout(done, MAX_DURATION_MS);
  };

  function done() {
    if (!active.current) return;
    active.current = false;
    clearTimers();
    setProgress(100);
    timers.current.hide = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 250);
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (isNavigationClick(e)) start();
    };
    // Back/forward: only when it lands on another page, not a #hash on this one.
    const onPop = () => {
      if (location.pathname + location.search !== renderedUrl.current) start();
    };
    // Capture phase: Next's <Link> calls preventDefault on every click it handles,
    // so we look at the link itself before that happens.
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The new page has rendered once the URL the router reports changes.
  useEffect(() => {
    renderedUrl.current = location.pathname + location.search;
    done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  return (
    <div
      aria-hidden
      className="fixed top-0 inset-x-0 z-[100] h-[3px] pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 200ms ease" }}
    >
      <div
        className="absolute top-0 bottom-0 start-0"
        style={{
          width: `${progress}%`,
          background: "linear-gradient(90deg, var(--gold-dark), var(--gold))",
          boxShadow: "0 0 8px var(--gold)",
          transition: progress === 0 ? "none" : "width 200ms ease-out",
        }}
      />
    </div>
  );
}

/** Thin gold loading line at the top of the screen while moving between pages. */
export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
