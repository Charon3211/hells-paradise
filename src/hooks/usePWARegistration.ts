import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { useAppStore } from '../state/useAppStore';

/**
 * Service-worker registration (Workbox, autoUpdate, precache-everything).
 * - offline-ready and controller-change (update applied) surface as toasts;
 * - no update can interrupt a workout: the toast says "restart to apply",
 *   the new SW activates in the background and is used on next cold start.
 */
export function usePWARegistration(): void {
  const pushToast = useAppStore((s) => s.pushToast);
  useEffect(() => {
    let firstController = true;
    const onControllerChange = (): void => {
      if (firstController) {
        firstController = false;
        return;
      }
      pushToast('UPDATE INSTALLED // RESTART TO APPLY', 'success');
    };

    registerSW({
      immediate: true,
      onOfflineReady(): void {
        pushToast('OFFLINE MODE // READY', 'success');
      },
      onRegisterError(): void {
        pushToast('SW REGISTER FAILED // OFFLINE UNAVAILABLE', 'error');
      },
    });

    navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange);
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, [pushToast]);
}
