import * as React from "react";

const MOBILE_BREAKPOINT = 768;
const MEDIA_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function subscribe(callback: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }
  const mql = window.matchMedia(MEDIA_QUERY);
  mql.addEventListener("change", callback);
  // Schedule an immediate post-hydration check so initial SSR (false) transitions
  // cleanly on mobile viewports without causing a React #418 hydration mismatch.
  const id = window.requestAnimationFrame(callback);
  return () => {
    window.cancelAnimationFrame(id);
    mql.removeEventListener("change", callback);
  };
}

let hydratedOnClient = false;

function getSnapshot() {
  if (typeof window === "undefined" || !hydratedOnClient) {
    hydratedOnClient = true;
    return false;
  }
  return window.matchMedia(MEDIA_QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
}
