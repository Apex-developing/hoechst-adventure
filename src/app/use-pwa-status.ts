import { useCallback, useEffect, useRef, useState } from 'react';

export function usePwaStatus() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const applyingUpdateRef = useRef(false);
  const [supported, setSupported] = useState(true);
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [registrationError, setRegistrationError] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV) {
      setSupported(false);
      return;
    }
    if (!('serviceWorker' in navigator)) {
      setSupported(false);
      return;
    }

    let active = true;
    const handleControllerChange = () => {
      if (!applyingUpdateRef.current) return;
      applyingUpdateRef.current = false;
      window.location.reload();
    };
    const checkForUpdate = () => { void registrationRef.current?.update().catch(() => undefined); };
    const checkWhenVisible = () => { if (document.visibilityState === 'visible') checkForUpdate(); };
    const updateInterval = window.setInterval(checkForUpdate, 60 * 60 * 1000);

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', checkWhenVisible);

    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).then((registration) => {
      if (!active) return;
      registrationRef.current = registration;
      setRegistrationError(false);

      const inspectInstallingWorker = () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (!active || worker.state !== 'installed') return;
          if (navigator.serviceWorker.controller) setNeedRefresh(true);
          else setOfflineReady(true);
        });
      };
      registration.addEventListener('updatefound', inspectInstallingWorker);
      inspectInstallingWorker();

      if (registration.waiting && navigator.serviceWorker.controller) setNeedRefresh(true);
      if (registration.active && navigator.serviceWorker.controller) setOfflineReady(true);
      void navigator.serviceWorker.ready.then((readyRegistration) => {
        if (active && readyRegistration.active) setOfflineReady(true);
      });
    }).catch(() => {
      if (active) setRegistrationError(true);
    });

    return () => {
      active = false;
      window.clearInterval(updateInterval);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', checkWhenVisible);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    const waitingWorker = registrationRef.current?.waiting;
    if (!waitingWorker) return false;
    applyingUpdateRef.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    // The listener reloads only when this specific update takes control.
    setNeedRefresh(false);
    return true;
  }, []);

  const dismissUpdate = useCallback(() => setNeedRefresh(false), []);

  return { supported, offlineReady, needRefresh, registrationError, applyUpdate, dismissUpdate };
}
