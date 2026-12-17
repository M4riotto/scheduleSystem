import { useSyncExternalStore } from "react";

function subscribeToNothing() {
  return () => {};
}

/**
 * true somente no navegador, depois da hidratação.
 * Substitui o padrão `useEffect(() => setMounted(true), [])`, que o React
 * desaconselha (setState síncrono dentro de efeito).
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}
