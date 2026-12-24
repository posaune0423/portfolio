import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

/** False on the server and during hydration, true from the first client-only render onwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
