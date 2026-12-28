import { useRegisterSW } from 'virtual:pwa-register/preact';

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // A Home Screen app is resumed far more often than it is reloaded.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    },
  });

  if (!needRefresh) return null;
  return (
    <div class="toast" role="status">
      <span>A new version is ready.</span>
      <button class="button button-primary" onClick={() => void updateServiceWorker(true)}>
        Update
      </button>
    </div>
  );
}
