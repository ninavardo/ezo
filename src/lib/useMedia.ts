"use client";

import { useSyncExternalStore } from "react";

export function useMedia(query: string, serverValue = false) {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

type NavigatorHints = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

function isLowPower() {
  const n = navigator as NavigatorHints;
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 4 || Boolean(n.connection?.saveData);
}

/** Which version of the map experience this device should get. */
export function useCapabilities() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const small = useMedia("(max-width: 767px)");
  const lowPower = useSyncExternalStore(
    () => () => {},
    isLowPower,
    () => false,
  );
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  return { hydrated, reduced, fine, small, lowPower, richReveal: hydrated && fine && !reduced && !lowPower };
}
